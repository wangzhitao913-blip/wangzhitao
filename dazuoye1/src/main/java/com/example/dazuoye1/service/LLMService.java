package com.example.dazuoye1.service;

import com.example.dazuoye1.config.LLMProperties;
import com.example.dazuoye1.config.SystemPromptConfig;
import com.example.dazuoye1.model.ChatMessage;
import com.example.dazuoye1.model.ChatResponse;
import com.example.dazuoye1.model.ToolCall;
import com.example.dazuoye1.model.ToolResult;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.*;

@Service
public class LLMService {
    private static final Logger log = LoggerFactory.getLogger(LLMService.class);

    private final LLMProperties properties;
    private final RestClient restClient;
    private final ObjectMapper objectMapper;
    private final KnowledgeBaseService knowledgeBaseService;
    private final ToolService toolService;

    private final Map<String, List<ChatMessage>> sessionHistory = new LinkedHashMap<>();

    // 图片请求时使用精简的系统提示词，聚焦于图片识别与解答
    public static final String IMAGE_SYSTEM_PROMPT = """
        你是一个专业的图片识别与解答助手。用户上传了一张图片，请仔细识别图片中的所有内容。

        ## 识别规则
        1. 逐字识别图片中的所有文字、公式、代码、数字，不要遗漏任何细节。
        2. 如果图片中有数学题/编程题/物理题等题目，先完整抄录题目原文，再逐步解答。
        3. 如果图片中有代码，先完整抄录代码，再进行分析。
        4. 如果图片中有图表/流程图/架构图，先描述图中内容，再进行解释。
        5. 如果图片模糊或不清晰，请告知用户哪些部分无法辨认，建议重新拍摄。

        ## 回答格式
        - 使用中文回答
        - 先给出你从图片中识别到的完整内容
        - 再针对内容进行解答或分析
        - 使用 Markdown 格式组织回答
        """;

    public LLMService(LLMProperties properties, RestClient restClient, ObjectMapper objectMapper,
                      KnowledgeBaseService knowledgeBaseService, ToolService toolService) {
        this.properties = properties;
        this.restClient = restClient;
        this.objectMapper = objectMapper;
        this.knowledgeBaseService = knowledgeBaseService;
        this.toolService = toolService;
    }

    public ChatResponse chat(String sessionId, String userMessage, String image) {
        log.info("[用户输入] session={}, message={}, hasImage={}", sessionId, userMessage, image != null);

        ChatResponse response = new ChatResponse();
        response.setSessionId(sessionId);

        long startTime = System.currentTimeMillis();

        // Step 1: Knowledge retrieval
        List<String> knowledgeResults = knowledgeBaseService.search(userMessage);
        response.setSources(knowledgeResults);
        log.info("[知识检索] 检索到 {} 条相关内容", knowledgeResults.size());

        // Step 2: Build conversation
        List<ChatMessage> history = sessionHistory.computeIfAbsent(sessionId, k -> new ArrayList<>());
        List<ChatMessage> messages = buildMessages(history, userMessage, image, knowledgeResults);

        // Step 3: Call LLM — 图片请求时跳过工具，让模型专注识图
        StringBuilder thinkingBuilder = new StringBuilder();
        List<ChatResponse.ToolCallRecord> toolRecords = new ArrayList<>();

        String finalAnswer;
        if (image != null && !image.isEmpty()) {
            thinkingBuilder.append("检测到图片输入，跳过工具调用，直接进行多模态识别\n");
            finalAnswer = callLLMWithoutTools(messages, true);
        } else {
            finalAnswer = callLLMWithTools(messages, thinkingBuilder, toolRecords);
        }

        long elapsed = System.currentTimeMillis() - startTime;

        response.setAnswer(finalAnswer);
        response.setThinking(thinkingBuilder.toString());
        response.setToolCalls(toolRecords);
        response.setToolCallCount(toolRecords.size());

        // Update history
        history.add(new ChatMessage("user", userMessage, image));
        history.add(new ChatMessage("assistant", finalAnswer));
        if (history.size() > 20) {
            history.subList(0, 2).clear();
        }

        log.info("[LLM完成] session={}, 耗时={}ms, 工具调用={}次, 回答长度={}",
                sessionId, elapsed, toolRecords.size(), finalAnswer.length());

        return response;
    }

    private List<ChatMessage> buildMessages(List<ChatMessage> history, String userMessage, String image, List<String> knowledgeResults) {
        List<ChatMessage> messages = new ArrayList<>();

        if (image != null && !image.isEmpty()) {
            // 图片请求：使用精简的识图专用提示词，不附加知识库检索结果
            messages.add(new ChatMessage("system", IMAGE_SYSTEM_PROMPT));
        } else {
            StringBuilder systemContent = new StringBuilder(SystemPromptConfig.SYSTEM_PROMPT);
            if (!knowledgeResults.isEmpty()) {
                systemContent.append("\n\n## 知识库检索结果\n以下是从课程知识库中检索到的相关内容，请优先参考：\n");
                for (int i = 0; i < knowledgeResults.size(); i++) {
                    systemContent.append("\n【参考资料").append(i + 1).append("】\n");
                    systemContent.append(knowledgeResults.get(i)).append("\n");
                }
            }
            messages.add(new ChatMessage("system", systemContent.toString()));
        }

        int start = Math.max(0, history.size() - 16);
        messages.addAll(history.subList(start, history.size()));

        messages.add(new ChatMessage("user", userMessage, image));

        return messages;
    }

    private String callLLMWithTools(List<ChatMessage> messages, StringBuilder thinking, List<ChatResponse.ToolCallRecord> toolRecords) {
        int maxIterations = 3;

        for (int i = 0; i < maxIterations; i++) {
            try {
                ObjectNode requestBody = buildRequestBody(messages);
                String url = properties.getBaseUrl() + "/v1/chat/completions";

                log.info("[LLM调用] URL={}, model={}, iteration={}", url, properties.getModel(), i + 1);
                thinking.append("【第").append(i + 1).append("轮LLM调用】\n");

                String responseJson = restClient.post()
                        .uri(url)
                        .header("Authorization", "Bearer " + properties.getKey())
                        .header("Content-Type", "application/json")
                        .body(requestBody.toString())
                        .retrieve()
                        .body(String.class);

                JsonNode response = objectMapper.readTree(responseJson);
                JsonNode choices = response.get("choices");
                if (choices == null || choices.isEmpty()) {
                    log.error("[LLM] 响应choices为空: {}", responseJson);
                    thinking.append("模型返回空结果\n");
                    return "抱歉，模型返回了空结果，请稍后重试。";
                }

                JsonNode choice = choices.get(0);
                JsonNode message = choice.get("message");

                if (message.has("tool_calls") && !message.get("tool_calls").isEmpty()) {
                    List<ToolCall> toolCalls = parseToolCalls(message.get("tool_calls"));
                    thinking.append("  模型决定调用 ").append(toolCalls.size()).append(" 个工具\n");

                    // Add assistant message with tool calls
                    ChatMessage assistantMsg = new ChatMessage("assistant", null);
                    assistantMsg.setToolCalls(toolCalls);
                    messages.add(assistantMsg);

                    // Execute tools and add results
                    for (ToolCall tc : toolCalls) {
                        String toolName = tc.getFunction().getName();
                        String args = tc.getFunction().getArguments();
                        log.info("[工具调用] tool={}, args={}", toolName, args);
                        thinking.append("  → 调用工具: ").append(toolName).append("\n");
                        thinking.append("  → 参数: ").append(args).append("\n");

                        ToolResult toolResult = toolService.execute(toolName, args);
                        log.info("[工具返回] tool={}, success={}, result={}",
                                toolName, toolResult.isSuccess(),
                                toolResult.getResult().length() > 200 ? toolResult.getResult().substring(0, 200) + "..." : toolResult.getResult());

                        thinking.append("  → 返回: ").append(toolResult.isSuccess() ? "成功" : "失败").append("\n");
                        String shortResult = toolResult.getResult().length() > 200 ?
                                toolResult.getResult().substring(0, 200) + "..." : toolResult.getResult();
                        thinking.append("  → 结果: ").append(shortResult).append("\n");

                        toolRecords.add(new ChatResponse.ToolCallRecord(
                                toolName, args, toolResult.getResult(), toolResult.isSuccess()));

                        ChatMessage toolMsg = new ChatMessage("tool", toolResult.getResult());
                        toolMsg.setToolCallId(tc.getId());
                        messages.add(toolMsg);
                    }
                } else {
                    String finalAnswer = message.get("content").asText();
                    thinking.append("  模型生成最终回答 (长度: ").append(finalAnswer.length()).append(")\n");
                    log.info("[LLM] 最终回答长度: {}", finalAnswer.length());
                    return finalAnswer;
                }
            } catch (Exception e) {
                log.error("[LLM] API调用异常", e);
                thinking.append("  LLM调用异常: ").append(e.getMessage()).append("\n");
                return "抱歉，调用大语言模型服务时出现错误: " + e.getMessage() + "。请检查API配置。";
            }
        }

        thinking.append("达到最大迭代次数，使用无工具模式获取回答\n");
        return callLLMWithoutTools(messages);
    }

    private String callLLMWithoutTools(List<ChatMessage> messages) {
        return callLLMWithoutTools(messages, false);
    }

    private String callLLMWithoutTools(List<ChatMessage> messages, boolean isImageRequest) {
        try {
            ObjectNode requestBody = buildRequestBodyWithoutTools(messages, isImageRequest);
            String url = properties.getBaseUrl() + "/v1/chat/completions";

            String responseJson = restClient.post()
                    .uri(url)
                    .header("Authorization", "Bearer " + properties.getKey())
                    .header("Content-Type", "application/json")
                    .body(requestBody.toString())
                    .retrieve()
                    .body(String.class);

            JsonNode response = objectMapper.readTree(responseJson);
            return response.get("choices").get(0).get("message").get("content").asText();
        } catch (Exception e) {
            log.error("[LLM] 最终调用异常", e);
            return "处理请求时出现错误，请稍后重试。";
        }
    }

    private ObjectNode buildRequestBody(List<ChatMessage> messages) {
        ObjectNode body = objectMapper.createObjectNode();
        body.put("model", properties.getModel());
        body.put("max_tokens", properties.getMaxTokens());
        body.put("temperature", properties.getTemperature());

        ArrayNode msgs = body.putArray("messages");
        for (ChatMessage msg : messages) {
            ObjectNode m = msgs.addObject();
            m.put("role", msg.getRole());

            // 多模态消息：如果带图片，content 用数组格式
            if (msg.getImage() != null && !msg.getImage().isEmpty()) {
                ArrayNode contentArray = m.putArray("content");
                if (msg.getContent() != null && !msg.getContent().isEmpty()) {
                    ObjectNode textPart = contentArray.addObject();
                    textPart.put("type", "text");
                    textPart.put("text", msg.getContent());
                }
                ObjectNode imagePart = contentArray.addObject();
                imagePart.put("type", "image_url");
                ObjectNode imageUrl = imagePart.putObject("image_url");
                imageUrl.put("url", msg.getImage());
            } else if (msg.getContent() != null) {
                m.put("content", msg.getContent());
            }

            if (msg.getToolCallId() != null) {
                m.put("tool_call_id", msg.getToolCallId());
            }
            if (msg.getToolCalls() != null && !msg.getToolCalls().isEmpty()) {
                ArrayNode tcArray = m.putArray("tool_calls");
                for (ToolCall tc : msg.getToolCalls()) {
                    ObjectNode tcNode = tcArray.addObject();
                    tcNode.put("id", tc.getId());
                    tcNode.put("type", tc.getType());
                    ObjectNode func = tcNode.putObject("function");
                    func.put("name", tc.getFunction().getName());
                    func.put("arguments", tc.getFunction().getArguments());
                }
            }
        }

        ArrayNode tools = body.putArray("tools");
        for (Map<String, Object> toolDef : toolService.getToolDefinitions()) {
            ObjectNode toolNode = tools.addObject();
            toolNode.put("type", "function");
            ObjectNode funcNode = toolNode.putObject("function");
            funcNode.put("name", (String) toolDef.get("name"));
            funcNode.put("description", (String) toolDef.get("description"));
            funcNode.set("parameters", objectMapper.valueToTree(toolDef.get("parameters")));
        }

        return body;
    }

    private ObjectNode buildRequestBodyWithoutTools(List<ChatMessage> messages) {
        return buildRequestBodyWithoutTools(messages, false);
    }

    private ObjectNode buildRequestBodyWithoutTools(List<ChatMessage> messages, boolean isImageRequest) {
        ObjectNode body = objectMapper.createObjectNode();
        body.put("model", properties.getModel());
        body.put("max_tokens", properties.getMaxTokens());
        // 图片请求使用更低的 temperature 提高识别的确定性
        body.put("temperature", isImageRequest ? 0.3 : properties.getTemperature());

        ArrayNode msgs = body.putArray("messages");
        for (ChatMessage msg : messages) {
            ObjectNode m = msgs.addObject();
            m.put("role", msg.getRole());

            // 多模态消息：如果带图片，content 用数组格式
            if (msg.getImage() != null && !msg.getImage().isEmpty()) {
                ArrayNode contentArray = m.putArray("content");
                if (msg.getContent() != null && !msg.getContent().isEmpty()) {
                    ObjectNode textPart = contentArray.addObject();
                    textPart.put("type", "text");
                    textPart.put("text", msg.getContent());
                }
                ObjectNode imagePart = contentArray.addObject();
                imagePart.put("type", "image_url");
                ObjectNode imageUrl = imagePart.putObject("image_url");
                imageUrl.put("url", msg.getImage());
            } else if (msg.getContent() != null) {
                m.put("content", msg.getContent());
            }
        }
        return body;
    }

    private List<ToolCall> parseToolCalls(JsonNode toolCallsNode) {
        List<ToolCall> toolCalls = new ArrayList<>();
        for (JsonNode tcNode : toolCallsNode) {
            ToolCall tc = new ToolCall();
            tc.setId(tcNode.get("id").asText());
            tc.setType(tcNode.get("type").asText());
            ToolCall.FunctionCall func = new ToolCall.FunctionCall();
            func.setName(tcNode.get("function").get("name").asText());
            func.setArguments(tcNode.get("function").get("arguments").asText());
            tc.setFunction(func);
            toolCalls.add(tc);
        }
        return toolCalls;
    }

    public void clearSession(String sessionId) {
        sessionHistory.remove(sessionId);
        log.info("[会话] session={} 已清除", sessionId);
    }
}
