@echo off
chcp 65001 >nul
echo ========================================
echo   若希服装管理系统 - 启动后端服务
echo ========================================
echo.

:: 检查是否已在运行
netstat -ano 2>nul | findstr ":3000" | findstr "LISTENING" >nul
if %errorlevel%==0 (
    echo [✓] 服务器已在运行 (端口 3000)
    echo.
    echo 现在可以打开微信开发者工具编译小程序了。
    pause
    exit /b
)

cd /d E:\fzgl\server
echo 正在启动服务器...
start "若希服务器" cmd /k "cd /d E:\fzgl\server && title 若希服务器 - 正在运行 && npm run dev"

echo 等待服务器就绪...
:wait
timeout /t 2 /nobreak >nul
netstat -ano 2>nul | findstr ":3000" | findstr "LISTENING" >nul
if %errorlevel% neq 0 (
    echo   等待中...
    goto wait
)

echo [✓] 服务器已就绪！(http://localhost:3000)
echo.
echo 现在可以打开微信开发者工具编译小程序了。
echo.
echo 提示：不要关闭"若希服务器 - 正在运行"窗口。
pause
