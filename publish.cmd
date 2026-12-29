@echo off
setlocal
cd /d "%~dp0"
set "PATH=%CD%\.tools\bin;%PATH%"
where gh >nul 2>nul || goto failed
gh auth status --hostname github.com || gh auth login --hostname github.com --web --git-protocol https
if errorlevel 1 goto failed
gh auth setup-git --hostname github.com || goto failed
git remote get-url origin >nul 2>nul
if errorlevel 1 (
  gh repo create gambit-trainer --public --source=. --remote=origin || goto failed
)
for /f "delims=" %%g in ('gh api user --jq .login') do set "LOGIN=%%g"
if not defined LOGIN goto failed
for /f "delims=" %%g in ('gh repo view --json nameWithOwner --jq .nameWithOwner') do set "REPO=%%g"
if /I not "%REPO%"=="%LOGIN%/gambit-trainer" goto failed
gh api repos/%REPO%/pages >nul 2>nul || gh api --method POST repos/%REPO%/pages -f build_type=workflow || goto failed
git push -u origin main || goto failed
echo https://%LOGIN%.github.io/gambit-trainer/
gh run list --workflow pages.yml
pause
exit /b 0
:failed
echo Publication failed. Check GitHub access and the repository name.
pause
exit /b 1
