@echo off
chcp 65001 >nul
cd /d "%~dp0"
set JAVA_HOME=D:\JDK

echo ============================================
echo   清理运行环境...
echo ============================================

:: 1. 停止残留 Gradle daemon
echo [1/3] 停止残留 Gradle daemon...
call .\gradlew.bat --stop >nul 2>&1

:: 2. 清理 Gradle 锁文件 (sandbox 可能导致权限问题)
echo [2/3] 清理 Gradle 锁文件...
if exist ".gradle\buildOutputCleanup" (
    rmdir /s /q ".gradle\buildOutputCleanup" 2>nul
)

:: 3. 杀掉占用 8080 端口的进程
echo [3/3] 检查并释放 8080 端口...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":8080.*LISTENING" 2^>nul') do (
    echo   关闭占用进程 PID=%%a
    taskkill /f /pid %%a >nul 2>&1
    timeout /t 2 /nobreak >nul
)

echo.
echo ============================================
echo   启动 Spring Boot 应用...
echo ============================================
echo.

.\gradlew.bat bootRun
pause
