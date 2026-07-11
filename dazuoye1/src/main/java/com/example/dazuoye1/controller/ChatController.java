package com.example.dazuoye1.controller;

import com.example.dazuoye1.model.ChatRequest;
import com.example.dazuoye1.model.ChatResponse;
import com.example.dazuoye1.service.LLMService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api")
public class ChatController {
    private static final Logger log = LoggerFactory.getLogger(ChatController.class);

    private final LLMService llmService;

    public ChatController(LLMService llmService) {
        this.llmService = llmService;
    }

    @PostMapping("/chat")
    public ResponseEntity<ChatResponse> chat(@RequestBody ChatRequest request) {
        String sessionId = request.getSessionId() != null ? request.getSessionId() : UUID.randomUUID().toString();
        log.info("[API] 收到聊天请求 - session={}, message={}", sessionId, request.getMessage());

        if ((request.getMessage() == null || request.getMessage().isBlank())
                && (request.getImage() == null || request.getImage().isBlank())) {
            return ResponseEntity.badRequest()
                    .body(new ChatResponse("请输入您的问题或上传图片。"));
        }

        ChatResponse response = llmService.chat(sessionId, request.getMessage(), request.getImage());
        log.info("[API] 返回响应 - session={}, 工具调用={}次, 回答长度={}",
                sessionId, response.getToolCallCount(),
                response.getAnswer() != null ? response.getAnswer().length() : 0);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/chat/clear")
    public ResponseEntity<Map<String, String>> clearSession(@RequestBody Map<String, String> body) {
        String sessionId = body.get("sessionId");
        if (sessionId != null) {
            llmService.clearSession(sessionId);
            log.info("[API] 会话已清除 - session={}", sessionId);
        }
        return ResponseEntity.ok(Map.of("status", "ok", "message", "会话已清除"));
    }

    @GetMapping("/health")
    public ResponseEntity<Map<String, String>> health() {
        return ResponseEntity.ok(Map.of(
                "status", "ok",
                "service", "AI 学习助手",
                "version", "1.0.0"
        ));
    }
}
