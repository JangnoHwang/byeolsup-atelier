# 별숲 아틀리에 — GitHub 자동 APK 빌드 & Vercel 무료 웹 배포 가이드

현재 프로젝트에는 **Git 저장소(초기 커밋 완료)**, **안드로이드 자동 APK 빌드(`.github/workflows/build-android-apk.yml`)**, **Vercel 무료 웹 배포(`vercel.json`)** 설정이 모두 준비되어 있습니다.

---

## 1. GitHub에 올려서 안드로이드 `.apk` 설치 파일 받기 (약 3분)

1. [GitHub 새 저장소 만들기](https://github.com/new)에서 Repository name에 `byeolsup-atelier`를 입력하고 **Create repository**를 누릅니다.
2. 이 폴더(`c:\gemini\동화구연`)에서 PowerShell을 열고, 방금 만든 내 저장소 주소로 아래 두 줄을 실행합니다:
   ```powershell
   git remote add origin https://github.com/<내_아이디>/byeolsup-atelier.git
   git push -u origin main
   ```
3. GitHub 저장소 상단의 **Actions** 탭을 클릭하면 **`Build Android APK (별숲 아틀리에)`**가 자동으로 실행됩니다 (약 3~4분 소요).
4. 완료된 실행을 클릭해 하단 **Artifacts**에서 **`byeolsup-atelier-debug-apk`**를 다운로드하고 압축을 풀면 `app-debug.apk` 파일이 나옵니다.
5. 이 `app-debug.apk` 파일을 와이프분 갤럭시 스마트폰(카카오톡 나에게 보내기 등)으로 보내 실행하면 안드로이드 정식 앱으로 설치됩니다!

---

## 2. 집 밖에서도 폰 앱으로 쓰기 — Vercel 무료 웹 배포 (약 1분)

### 방법 A) 폴더의 배치 파일로 바로 배포하기 (가장 빠름)
1. 폴더의 **`웹배포_Vercel.bat`**을 더블클릭합니다.
2. Vercel 로그인(GitHub 또는 Google 계정)을 1회 진행하고 엔터를 누르면 약 30초 뒤 `https://byeolsup-atelier-xxx.vercel.app` 같은 영구 HTTPS 주소가 발급됩니다!

### 방법 B) GitHub과 Vercel 연동하기 (추천 — 앞으로 수정할 때마다 자동 반영)
1. [Vercel 대시보드](https://vercel.com/new)에서 GitHub 계정으로 로그인합니다.
2. 방금 올린 `byeolsup-atelier` 저장소 옆의 **Import → Deploy**를 누릅니다.
3. 발급된 `https://...vercel.app` 주소를 와이프분 아이폰(Safari → 공유 → 홈 화면에 추가)이나 갤럭시(Chrome → 앱 설치)로 열면 집 밖 카페에서도, 오프라인 상태에서도 완벽한 스마트폰 앱으로 작동합니다!

> **팁**: PC 앱 좌측 하단 **「스마트폰 앱 · QR 연결」** 창의 주소 입력칸에 발급된 `https://...vercel.app` 주소를 붙여넣으면, 와이프분 폰으로 바로 찍을 수 있는 QR코드가 즉시 만들어집니다.
