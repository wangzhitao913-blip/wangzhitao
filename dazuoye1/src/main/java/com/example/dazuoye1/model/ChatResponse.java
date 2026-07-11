package com.example.dazuoye1.model;

import java.util.ArrayList;
import java.util.List;

public class ChatResponse {
    private String answer;
    private String thinking;
    private List<String> sources;
    private List<ToolCallRecord> toolCalls;
    private int toolCallCount;
    private String sessionId;

    public ChatResponse() {
        this.sources = new ArrayList<>();
        this.toolCalls = new ArrayList<>();
    }

    public ChatResponse(String answer) {
        this.answer = answer;
        this.sources = new ArrayList<>();
        this.toolCalls = new ArrayList<>();
    }

    public String getAnswer() { return answer; }
    public void setAnswer(String answer) { this.answer = answer; }

    public String getThinking() { return thinking; }
    public void setThinking(String thinking) { this.thinking = thinking; }

    public List<String> getSources() { return sources; }
    public void setSources(List<String> sources) { this.sources = sources; }

    public List<ToolCallRecord> getToolCalls() { return toolCalls; }
    public void setToolCalls(List<ToolCallRecord> toolCalls) { this.toolCalls = toolCalls; }

    public int getToolCallCount() { return toolCallCount; }
    public void setToolCallCount(int toolCallCount) { this.toolCallCount = toolCallCount; }

    public String getSessionId() { return sessionId; }
    public void setSessionId(String sessionId) { this.sessionId = sessionId; }

    public static class ToolCallRecord {
        private String toolName;
        private String arguments;
        private String result;
        private boolean success;

        public ToolCallRecord() {}

        public ToolCallRecord(String toolName, String arguments, String result, boolean success) {
            this.toolName = toolName;
            this.arguments = arguments;
            this.result = result;
            this.success = success;
        }

        public String getToolName() { return toolName; }
        public void setToolName(String toolName) { this.toolName = toolName; }

        public String getArguments() { return arguments; }
        public void setArguments(String arguments) { this.arguments = arguments; }

        public String getResult() { return result; }
        public void setResult(String result) { this.result = result; }

        public boolean isSuccess() { return success; }
        public void setSuccess(boolean success) { this.success = success; }
    }
}
