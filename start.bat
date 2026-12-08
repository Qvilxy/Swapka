@echo off
chcp 65001 >nul
title Swapka Launcher

set "TUNNEL_LOG=%~dp0tunnel_log.txt"
set "TUNNEL_URL_FILE=%~dp0tunnel_url.txt"

:: Очищаем старые логи
if exist "%TUNNEL_LOG%" del /f /q "%TUNNEL_LOG%"
if exist "%TUNNEL_URL_FILE%" del /f /q "%TUNNEL_URL_FILE%"

echo [1/3] Запуск API сервера...
start "Swapka API" cmd /k "cd /d %~dp0backend\Swapka.Api && dotnet run"

echo [2/3] Ожидание запуска сервера (5 сек)...
timeout /t 5 /nobreak >nul

echo [3/3] Запуск Cloudflare туннеля и ожидание URL...
:: Запускаем туннель, перенаправляя stderr в лог-файл
start "Cloudflare Tunnel" cmd /c "cloudflared tunnel --url http://localhost:5172 2>>%TUNNEL_LOG%"

:: Ждем до 40 секунд, пока в логе появится URL
echo   Ожидание появления туннеля...
for /l %%i in (1,1,20) do (
    if exist "%TUNNEL_URL_FILE%" goto :tunnel_ready
    
    :: Парсим лог через PowerShell каждые 2 секунды
    powershell -NoProfile -Command "$log = Get-Content '%TUNNEL_LOG%' -ErrorAction SilentlyContinue; $m = [regex]::Match(($log -join ' '), 'https://[a-z0-9\-]+\.trycloudflare\.com'); if ($m.Success) { $m.Value | Out-File -FilePath '%TUNNEL_URL_FILE%' -Encoding utf8 }"
    
    timeout /t 2 /nobreak >nul
)

:tunnel_ready
if exist "%TUNNEL_URL_FILE%" (
    set /p TUNNEL_URL=<"%TUNNEL_URL_FILE%"
    echo   УСПЕХ! URL туннеля: %TUNNEL_URL%
) else (
    echo   ВНИМАНИЕ: Не удалось автоматически определить URL туннеля.
    echo   Проверьте окно 'Cloudflare Tunnel' и впишите URL вручную в notify_bot.py
)

echo.
echo [4/4] Запуск Telegram бота...
start "Notify Bot" cmd /k "cd /d %~dp0bot && python notify_bot.py"

echo.
echo ============================================
echo   Все сервисы запущены!
echo   Не закрывайте это окно.
echo ============================================
pause