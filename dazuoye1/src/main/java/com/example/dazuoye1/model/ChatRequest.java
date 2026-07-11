package com.example.dazuoye1.model;

public class ChatRequest {
    private String message;
    private String sessionId;
    private String image; // base64 编码的图片（含 data:image/xxx;base64, 前缀）

    public String getMessage() { return message; }
    public void setMessage(String message) { this.message = message; }
    public String getSessionId() { return sessionId; }
    public void setSessionId(String sessionId) { this.sessionId = sessionId; }
    public String getImage() { return image; }
    public void setImage(String image) { this.image = image; }
}
