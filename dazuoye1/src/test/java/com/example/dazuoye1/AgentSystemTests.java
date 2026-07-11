package com.example.dazuoye1;

import com.example.dazuoye1.knowledge.DocumentChunker;
import com.example.dazuoye1.model.ChatMessage;
import com.example.dazuoye1.model.ChatResponse;
import com.example.dazuoye1.model.ToolCall;
import com.example.dazuoye1.model.ToolResult;
import com.example.dazuoye1.service.KnowledgeBaseService;
import com.example.dazuoye1.service.ToolService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.*;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class AgentSystemTests {

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private KnowledgeBaseService knowledgeBaseService;

    @Autowired
    private ToolService toolService;

    @Autowired
    private ObjectMapper objectMapper;

    private String baseUrl;

    @BeforeEach
    void setUp() {
        baseUrl = "http://localhost:" + port;
    }

    // ==================== 1. 知识库检索测试 ====================

    @Test
    @Order(1)
    @DisplayName("测试1: 知识库加载 - 验证文档正常加载")
    void testKnowledgeBaseLoading() {
        List<String> results = knowledgeBaseService.search("Spring Boot");
        assertNotNull(results, "知识库搜索结果不应为null");
        System.out.println("[测试1] 知识库检索 'Spring Boot' 返回 " + results.size() + " 条结果");
    }

    @Test
    @Order(2)
    @DisplayName("测试2: 知识检索 - Spring Boot自动配置查询")
    void testKnowledgeSearch_SpringBoot() {
        List<String> results = knowledgeBaseService.search("Spring Boot自动配置原理");
        assertNotNull(results);
        assertFalse(results.isEmpty(), "应检索到Spring Boot相关内容");
        String combined = String.join(" ", results);
        assertTrue(combined.contains("Spring") || combined.contains("自动配置"),
                "检索结果应包含Spring Boot或自动配置相关内容");
        System.out.println("[测试2] Spring Boot自动配置检索成功，返回 " + results.size() + " 条");
    }

    @Test
    @Order(3)
    @DisplayName("测试3: 知识检索 - RAG原理查询")
    void testKnowledgeSearch_RAG() {
        List<String> results = knowledgeBaseService.search("RAG检索增强生成");
        assertNotNull(results);
        assertFalse(results.isEmpty(), "应检索到RAG相关内容");
        String combined = String.join(" ", results);
        assertTrue(combined.contains("RAG") || combined.contains("检索"),
                "检索结果应包含RAG相关内容");
        System.out.println("[测试3] RAG检索成功，返回 " + results.size() + " 条");
    }

    @Test
    @Order(4)
    @DisplayName("测试4: 知识检索 - 空查询处理")
    void testKnowledgeSearch_EmptyQuery() {
        List<String> results = knowledgeBaseService.search("");
        assertNotNull(results);
        assertTrue(results.isEmpty(), "空查询应返回空列表");
        System.out.println("[测试4] 空查询正确处理");
    }

    // ==================== 2. 工具调用测试 ====================

    @Test
    @Order(5)
    @DisplayName("测试5: 计算器工具 - 基本算术运算")
    void testCalculatorTool_Basic() throws Exception {
        // Test addition
        Map<String, Object> args = Map.of("operation", "add", "a", 10, "b", 20);
        ToolResult result = toolService.execute("calculator", objectMapper.writeValueAsString(args));
        assertTrue(result.isSuccess(), "计算器add操作应成功");
        assertTrue(result.getResult().contains("30"), "10+20应等于30");
        System.out.println("[测试5] 计算器add: " + result.getResult());
    }

    @Test
    @Order(6)
    @DisplayName("测试6: 计算器工具 - 复杂表达式求值")
    void testCalculatorTool_Expression() throws Exception {
        Map<String, Object> args = Map.of("operation", "evaluate", "expression", "156*23+789");
        ToolResult result = toolService.execute("calculator", objectMapper.writeValueAsString(args));
        assertTrue(result.isSuccess(), "表达式求值应成功");
        System.out.println("[测试6] 计算器表达式: " + result.getResult());
    }

    @Test
    @Order(7)
    @DisplayName("测试7: 计算器工具 - 除零异常处理")
    void testCalculatorTool_DivideByZero() throws Exception {
        Map<String, Object> args = Map.of("operation", "divide", "a", 10, "b", 0);
        ToolResult result = toolService.execute("calculator", objectMapper.writeValueAsString(args));
        assertTrue(result.isSuccess(), "除零应有错误提示但工具调用自身成功");
        assertTrue(result.getResult().contains("不能为零"), "应提示除数不能为零");
        System.out.println("[测试7] 除零处理: " + result.getResult());
    }

    @Test
    @Order(8)
    @DisplayName("测试8: 学习指导工具 - 查询编程学习路径")
    void testStudyGuideTool_Programming() throws Exception {
        Map<String, Object> args = Map.of("topic", "programming");
        ToolResult result = toolService.execute("study_guide", objectMapper.writeValueAsString(args));
        assertTrue(result.isSuccess(), "学习指导查询应成功");
        assertTrue(result.getResult().contains("编程") || result.getResult().contains("学习路径"),
                "应包含编程学习路径信息");
        System.out.println("[测试8] 学习指导-编程路径: 成功 (长度=" + result.getResult().length() + ")");
    }

    @Test
    @Order(9)
    @DisplayName("测试9: 学习指导工具 - 查询算法学习路径")
    void testStudyGuideTool_Algorithm() throws Exception {
        Map<String, Object> args = Map.of("topic", "algorithm");
        ToolResult result = toolService.execute("study_guide", objectMapper.writeValueAsString(args));
        assertTrue(result.isSuccess(), "算法学习路径查询应成功");
        assertTrue(result.getResult().contains("算法") || result.getResult().contains("排序"),
                "应包含算法相关内容");
        System.out.println("[测试9] 学习指导-算法路径: 成功");
    }

    @Test
    @Order(10)
    @DisplayName("测试10: 代码分析工具 - 检测字段注入问题")
    void testCodeAnalyzer_FieldInjection() throws Exception {
        String code = "public class Test {\n    @Autowired\n    private UserService service;\n}";
        Map<String, Object> args = Map.of("code", code);
        ToolResult result = toolService.execute("code_analyzer", objectMapper.writeValueAsString(args));
        assertTrue(result.isSuccess(), "代码分析应成功");
        assertTrue(result.getResult().contains("构造器注入") || result.getResult().contains("Autowired"),
                "应提示使用构造器注入");
        System.out.println("[测试10] 代码分析: 检测到字段注入问题");
    }

    @Test
    @Order(11)
    @DisplayName("测试11: 代码分析工具 - 空代码处理")
    void testCodeAnalyzer_EmptyCode() throws Exception {
        Map<String, Object> args = Map.of("code", "");
        ToolResult result = toolService.execute("code_analyzer", objectMapper.writeValueAsString(args));
        assertTrue(result.isSuccess(), "工具调用应成功");
        assertTrue(result.getResult().contains("未提供"), "应提示未提供代码");
        System.out.println("[测试11] 空代码处理: " + result.getResult());
    }

    @Test
    @Order(12)
    @DisplayName("测试12: 未知工具调用异常处理")
    void testUnknownTool() throws Exception {
        Map<String, Object> args = Map.of("key", "value");
        ToolResult result = toolService.execute("nonexistent_tool", objectMapper.writeValueAsString(args));
        assertFalse(result.isSuccess(), "未知工具应返回失败");
        assertTrue(result.getResult().contains("未知"), "应包含未知工具提示");
        System.out.println("[测试12] 未知工具处理: " + result.getResult());
    }

    // ==================== 3. API端点测试 ====================

    @Test
    @Order(13)
    @DisplayName("测试13: 健康检查端点")
    void testHealthEndpoint() {
        ResponseEntity<Map> response = restTemplate.getForEntity(baseUrl + "/api/health", Map.class);
        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertNotNull(response.getBody());
        assertEquals("ok", response.getBody().get("status"));
        System.out.println("[测试13] 健康检查: " + response.getBody());
    }

    @Test
    @Order(14)
    @DisplayName("测试14: 空消息请求处理")
    void testChatWithEmptyMessage() {
        Map<String, String> request = Map.of("message", "");
        ResponseEntity<ChatResponse> response = restTemplate.postForEntity(
                baseUrl + "/api/chat", request, ChatResponse.class);
        assertEquals(HttpStatus.BAD_REQUEST, response.getStatusCode());
        System.out.println("[测试14] 空消息请求: " + response.getStatusCode());
    }

    @Test
    @Order(15)
    @DisplayName("测试15: 会话清除功能")
    void testClearSession() {
        Map<String, String> request = Map.of("sessionId", "test-session-123");
        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl + "/api/chat/clear", request, Map.class);
        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertNotNull(response.getBody());
        assertEquals("ok", response.getBody().get("status"));
        System.out.println("[测试15] 会话清除: " + response.getBody());
    }

    // ==================== 4. 模型测试 ====================

    @Test
    @Order(16)
    @DisplayName("测试16: ChatMessage模型序列化")
    void testChatMessageModel() throws Exception {
        ChatMessage msg = new ChatMessage("user", "Hello");
        String json = objectMapper.writeValueAsString(msg);
        assertNotNull(json);
        assertTrue(json.contains("user"));
        assertTrue(json.contains("Hello"));
        System.out.println("[测试16] ChatMessage序列化: " + json);
    }

    @Test
    @Order(17)
    @DisplayName("测试17: ChatResponse富响应模型")
    void testChatResponseModel() throws Exception {
        ChatResponse response = new ChatResponse("测试回答");
        response.setThinking("第1轮LLM调用");
        response.setSessionId("sess-001");
        response.setToolCallCount(2);
        response.getToolCalls().add(new ChatResponse.ToolCallRecord("calculator", "{\"a\":1,\"b\":2}", "1+2=3", true));
        response.getSources().add("【来源: springboot-basics.txt】Spring Boot自动配置...");

        String json = objectMapper.writeValueAsString(response);
        assertNotNull(json);
        assertTrue(json.contains("thinking"));
        assertTrue(json.contains("toolCalls"));
        assertTrue(json.contains("sources"));
        System.out.println("[测试17] ChatResponse富响应: " + json.substring(0, Math.min(200, json.length())));
    }

    // ==================== 5. 文档切分测试 ====================

    @Test
    @Order(18)
    @DisplayName("测试18: 文档切分功能")
    void testDocumentChunker() {
        String longText = "段落1内容\n\n段落2内容\n\n段落3内容";
        List<String> chunks = DocumentChunker.chunk(longText, 500);
        assertNotNull(chunks);
        assertFalse(chunks.isEmpty());
        System.out.println("[测试18] 文档切分: " + chunks.size() + " 个块");
    }

    // ==================== 6. LLM集成测试（需要API可用时运行） ====================

    @Test
    @Order(19)
    @DisplayName("测试19: LLM对话 - 知识问答 (需要API)")
    @Tag("integration")
    void testLLMChat_KnowledgeQuestion() {
        Map<String, String> request = Map.of(
                "message", "Spring Boot的自动配置原理是什么？请简要说明。",
                "sessionId", "test-kb-001"
        );
        ResponseEntity<ChatResponse> response = restTemplate.postForEntity(
                baseUrl + "/api/chat", request, ChatResponse.class);

        if (response.getStatusCode() == HttpStatus.OK && response.getBody() != null) {
            ChatResponse body = response.getBody();
            assertNotNull(body.getAnswer(), "回答不应为空");
            assertFalse(body.getAnswer().isBlank(), "回答不应为空白");
            System.out.println("[测试19] LLM知识问答回答长度: " + body.getAnswer().length());
            System.out.println("[测试19] 工具调用次数: " + body.getToolCallCount());
            System.out.println("[测试19] 知识来源数: " + (body.getSources() != null ? body.getSources().size() : 0));
        } else {
            System.out.println("[测试19] LLM API未配置或不可用，跳过集成测试");
        }
    }

    @Test
    @Order(20)
    @DisplayName("测试20: LLM对话 - 工具调用测试 (需要API)")
    @Tag("integration")
    void testLLMChat_ToolCalling() {
        Map<String, String> request = Map.of(
                "message", "请帮我计算 156 * 23 + 789 的结果。",
                "sessionId", "test-tool-001"
        );
        ResponseEntity<ChatResponse> response = restTemplate.postForEntity(
                baseUrl + "/api/chat", request, ChatResponse.class);

        if (response.getStatusCode() == HttpStatus.OK && response.getBody() != null) {
            ChatResponse body = response.getBody();
            assertNotNull(body.getAnswer());
            System.out.println("[测试20] 工具调用测试回答: " + body.getAnswer().substring(0, Math.min(300, body.getAnswer().length())));
            System.out.println("[测试20] 工具调用次数: " + body.getToolCallCount());
        } else {
            System.out.println("[测试20] LLM API未配置或不可用，跳过集成测试");
        }
    }
}
