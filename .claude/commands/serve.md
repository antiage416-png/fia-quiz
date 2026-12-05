---
description: 개발 서버를 같은 네트워크(Wi-Fi)의 다른 기기에서도 열 수 있게 켜고 접속 주소를 알려 준다
allowed-tools: Bash(npm run dev:lan:*), Bash(curl:*), PowerShell
---

1. 5173 포트가 이미 쓰이고 있으면 서버가 켜져 있는 것이므로 새로 켜지 말고 주소만 알려 준다.
2. 아니면 `npm run dev:lan`을 **백그라운드로** 실행하고, http://localhost:5173 이 200을 돌려줄 때까지 기다린다.
3. 출력의 `Network:` 줄에서 주소를 찾아 아래 형식으로 알려 준다. 기본 브라우저로 http://localhost:5173 을 연다.

```
개발 서버를 켰습니다.
- 이 PC: http://localhost:5173
- 같은 Wi-Fi/공유기의 다른 기기: http://<Network 주소>:5173
- 검수 화면: http://localhost:5173/review
```

4. 함께 안내한다:
   - 다른 기기에서 안 열리면 Windows 방화벽 알림에서 Node.js를 '개인 네트워크' 허용했는지 확인.
   - 개발 서버는 이 PC가 켜져 있을 때만 동작한다. 인터넷 어디서나 쓰려면 배포 주소 https://fia-quiz.vercel.app 을 쓴다.
   - 여기서 플레이한 기록도 실제 온라인 랭킹에 저장된다.
