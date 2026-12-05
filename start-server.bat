@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 금융투자분석사 퀴즈 - 개발 서버
echo.
echo  금융투자분석사 퀴즈 개발 서버를 켭니다.
echo  - 이 PC:            http://localhost:5173
echo  - 같은 Wi-Fi 기기:  아래 Network 주소
echo  - 끄려면 이 창을 닫거나 Ctrl+C
echo.
if not exist node_modules (
  echo  처음 실행이라 패키지를 설치합니다...
  call npm install
)
call npm run dev:lan -- --open
pause
