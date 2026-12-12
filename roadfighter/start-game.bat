@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================
echo   DOUBLE DRAGON: NEON STREETS (Round 1/10)
echo ============================================
echo 로컬 서버를 시작합니다: http://127.0.0.1:3456
echo 이 폴더에 hero.glb / helper.glb 파일을 넣으면 자동으로 불러옵니다.
echo 종료하려면 이 창을 닫으세요.
echo.
start "" http://127.0.0.1:3456
node server.mjs
pause
