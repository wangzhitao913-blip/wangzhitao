package com.example.dazuoye1.model;

public class ToolResult {
    private String toolName;
    private String result;
    private boolean success;

    public ToolResult() {}

    public ToolResult(String toolName, String result, boolean success) {
        this.toolName = toolName;
        this.result = result;
        this.success = success;
    }

    public String getToolName() { return toolName; }
    public void setToolName(String toolName) { this.toolName = toolName; }
    public String getResult() { return result; }
    public void setResult(String result) { this.result = result; }
    public boolean isSuccess() { return success; }
    public void setSuccess(boolean success) { this.success = success; }
}