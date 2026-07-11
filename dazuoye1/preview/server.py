"""
AI 学习助手 - 预览代理服务器
静态文件服务 + 代理 /api/chat 到 Agnes AI 真实 API
"""
import http.server
import json
import urllib.request
import urllib.error
import os

PORT = 8091
PREVIEW_DIR = os.path.dirname(os.path.abspath(__file__))
AGNES_API_URL = "https://apihub.agnes-ai.com/v1/chat/completions"
AGNES_API_KEY = "sk-QN86H26O6qS8vRwXb8gxXFIAtli1SPwqjw1SRVUksFwOSLQI"
AGNES_MODEL = "agnes-2.0-flash"

SYSTEM_PROMPT = """你是「AI 学习助手」，一位全能型的智能学习伙伴。

## 图片识别与解答
当用户上传图片时，你具备图片识别能力：
- 识别图片中的文字、公式、代码、图表、题目等内容
- 解答图片中的数学题、编程题、物理题等
- 分析截图中的代码并给出改进建议
- 解释图表、流程图、架构图等
如果图片不清晰或无法识别，请告知用户并建议重新拍摄。

## 回答规范
1. 使用中文回复，语言专业且易懂。
2. 涉及知识点时，采用「概念定义 → 原理说明 → 代码/实例 → 学习建议」的结构化讲解。
3. 回答使用 Markdown 格式：用标题、列表、表格、代码块组织内容。
4. 如果图片中没有明确的题目或问题，请描述图片内容并询问用户需要什么帮助。"""


class PreviewHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=PREVIEW_DIR, **kwargs)

    def do_POST(self):
        if self.path == "/api/chat":
            self.proxy_chat()
        elif self.path == "/api/chat/clear":
            self.send_json({"status": "ok", "message": "会话已清除"})
        else:
            self.send_error(404)

    def do_GET(self):
        if self.path == "/api/health":
            self.send_json({"status": "ok", "service": "AI 学习助手 (预览代理)", "version": "1.0.0"})
        else:
            super().do_GET()

    def proxy_chat(self):
        content_length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(content_length)
        req_data = json.loads(body.decode("utf-8"))

        user_message = req_data.get("message", "")
        user_image = req_data.get("image")
        session_id = req_data.get("sessionId", "preview")

        # 构建 OpenAI 兼容请求
        if user_image:
            content_parts = []
            if user_message:
                content_parts.append({"type": "text", "text": user_message})
            else:
                content_parts.append({"type": "text", "text": "请识别并解答图片中的问题"})
            content_parts.append({"type": "image_url", "image_url": {"url": user_image}})
            messages = [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": content_parts}
            ]
        else:
            messages = [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": user_message}
            ]

        api_body = json.dumps({
            "model": AGNES_MODEL,
            "messages": messages,
            "max_tokens": 2048,
            "temperature": 0.7
        }).encode("utf-8")

        req = urllib.request.Request(
            AGNES_API_URL,
            data=api_body,
            headers={
                "Authorization": "Bearer " + AGNES_API_KEY,
                "Content-Type": "application/json"
            },
            method="POST"
        )

        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                api_result = json.loads(resp.read().decode("utf-8"))
                answer = api_result.get("choices", [{}])[0].get("message", {}).get("content", "")

                response = {
                    "answer": answer,
                    "thinking": "已通过 Agnes AI (" + AGNES_MODEL + ") 完成识别" + ("（含图片）" if user_image else ""),
                    "toolCalls": [],
                    "sources": [],
                    "toolCallCount": 0,
                    "sessionId": session_id
                }
                self.send_json(response)
        except urllib.error.HTTPError as e:
            error_msg = e.read().decode("utf-8", errors="replace")
            self.send_json({
                "answer": "API 调用失败 (HTTP " + str(e.code) + "): " + error_msg[:200],
                "thinking": "",
                "toolCalls": [],
                "sources": [],
                "toolCallCount": 0,
                "sessionId": session_id
            })
        except Exception as e:
            self.send_json({
                "answer": "请求出错: " + str(e),
                "thinking": "",
                "toolCalls": [],
                "sources": [],
                "toolCallCount": 0,
                "sessionId": session_id
            })

    def send_json(self, data):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format, *args):
        pass  # 静默日志


if __name__ == "__main__":
    server = http.server.HTTPServer(("0.0.0.0", PORT), PreviewHandler)
    print("AI 学习助手预览代理服务器启动: http://localhost:" + str(PORT))
    print("静态文件目录: " + PREVIEW_DIR)
    print("API 代理: /api/chat -> " + AGNES_API_URL)
    print("按 Ctrl+C 停止")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n服务器已停止")
        server.server_close()
