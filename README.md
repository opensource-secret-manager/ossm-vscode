# OSSM — AI와 공유할 내용은 직접 선택하세요

코드와 문서를 AI에 전달할 때, 필요한 맥락은 남기고 민감한 값은 가리세요.
OSSM은 VS Code 안에서 **드래그 → 우클릭 → 등록·마스킹·복원**으로 반복적인 비밀값 정리를 줄여 줍니다.

## 선택하고 우클릭하면 끝

| 하고 싶은 일 | 우클릭 메뉴 | 결과 |
|---|---|---|
| 선택한 API 키·개인정보를 기억하기 | **OSSM: Add Selection as Secret** | 프로젝트의 비밀값으로 등록. 첫 사용 시 저장소 자동 생성 |
| 선택 영역의 비밀값 가리기 | **OSSM: Mask Selection** | 등록된 값을 `[[MASKED-UUID]]`로 치환 |
| 선택한 토큰을 원래 값으로 복원 | **OSSM: Unmask Selection** | 선택 영역의 등록된 토큰만 원래 값으로 복원 |
| 허용한 범위만 AI에 붙여넣기 | **OSSM: Copy for AI — Only Selection** | 선택한 부분만 남기고 범위 밖은 숨김 표시로 대체해 복사 |

선택 영역의 Mask·Unmask는 **편집 중인 문서에만 적용**합니다. 저장하지 않은 문서에서도 사용할 수 있고, Ctrl+Z / Cmd+Z로 되돌릴 수 있습니다. 다른 영역의 같은 비밀값은 변경하지 않습니다.

비밀값 등록은 한 줄짜리 값을 대상으로 합니다. 여러 줄의 코드·문서는 등록된 비밀값을 마스킹하거나 AI 공유용으로 복사할 수 있습니다. 등록만으로 파일이 바뀌지는 않습니다.

## AI에게 보여줄 범위를 좁히세요

프로젝트 전체나 파일 전체를 붙여넣을 필요가 없을 때, AI가 알아야 할 함수·문단만 선택하세요.
**Copy for AI — Only Selection**은 선택한 내용만 포함하는 복사본을 만듭니다. 여러 선택 영역도 지원합니다.

```text
[OSSM: unselected content hidden]
AI와 공유하기로 선택한 코드 또는 문단
[OSSM: unselected content hidden]
```

범위 밖의 실제 내용은 클립보드에 포함되지 않으며 원본 파일은 그대로 유지됩니다.
숨김 표시는 복사본용 표시이며, 복원용 Secret 토큰으로 등록되는 것은 아닙니다.

**AI 공유 전 흐름:** 민감한 값 등록 → 필요한 영역 Mask → 공유할 범위 선택 → Copy for AI → AI 채팅에 붙여넣기.
선택 영역 안의 비밀값은 복사 명령이 자동으로 가리지 않으므로 먼저 Mask하세요.

OSSM은 공유할 텍스트를 준비하는 도구입니다. AI 확장의 파일 접근 권한을 제한하거나, 이미 전송한 정보를 회수하지는 않습니다.

## 파일·폴더도 한 번에

탐색기에서 파일 또는 폴더를 우클릭하면 **OSSM: Mask File or Folder**, **OSSM: Restore File or Folder**, **OSSM: Preview Masking**을 사용할 수 있습니다.
편집기에서 선택 영역이 없을 때도 파일 전체 Mask·Restore 메뉴가 표시됩니다.

파일·폴더 명령은 디스크 파일을 변경합니다. 대상에 저장되지 않은 편집 내용이 있으면 먼저 저장하거나 변경을 취소해야 합니다.
미리보기로 변경할 파일을 확인한 뒤 실행하세요. 현재 프로젝트의 등록 목록은 **OSSM: List Registered Secrets**에서 확인할 수 있습니다.

## 로컬에서 관리

- 별도 CLI 설치 없이 플랫폼별 VSIX에 포함된 OSSM을 사용합니다.
- 비밀값은 프로젝트 밖의 로컬 저장소에 보관됩니다. 파일은 평문이므로 Git에 올리지 마세요.
- 등록할 값과 선택 텍스트는 프로세스 인자 대신 표준입력으로 전달하며 확장 로그에 남기지 않습니다.
- 목록의 1~2글자 값은 그대로 표시되고, 긴 값은 앞 2글자만 표시됩니다.
- 같은 폴더 이름의 프로젝트는 기본 저장소 이름도 같습니다. 서로 분리할 프로젝트에는 CLI의 `--project` 등 별도 설정이 필요합니다.

## 지원 환경

Windows x64, macOS Apple Silicon / Intel, Linux x64 (glibc 2.35+).
Remote SSH / WSL에서는 원격 환경에 맞는 확장 패키지가 필요합니다.
브라우저 전용 가상 파일 시스템, Alpine Linux, Linux ARM64, Windows ARM64는 지원 대상에 포함하지 않습니다.

## 개발

Node.js 22 이상이 필요합니다. `package.json`의 `ossmCoreVersion`은 번들링할 코어 릴리스 버전입니다.

```sh
npm ci --ignore-scripts
npm run bundle-core -- win32-x64
npm test
npm run package -- --target win32-x64
```

타깃은 `win32-x64`, `darwin-arm64`, `darwin-x64`, `linux-x64` 중 하나입니다.
번들 스크립트는 고정된 버전의 실행 파일과 SHA256을 다운로드해 검증합니다. 코어 `v0.2.1` 릴리스가 먼저 게시되어야 합니다.

로컬 개발 시 `OSSM_LOCAL_BINARY` 환경 변수에 같은 OS·CPU의 `ossm` 실행 파일 절대 경로를 지정하면 다운로드 대신 사용합니다. 버전은 `ossmCoreVersion`과 같아야 합니다.
`npm run compile` 후 F5로 Extension Development Host를 실행할 수 있습니다.
CLI를 직접 지정하려면 사용자 설정의 `ossm.executablePath`에 OSSM 0.2.1 이상 실행 파일의 절대 경로를 넣습니다.

## 배포

GitHub 저장소 이름은 `opensource-secret-manager/ossm-vscode`를 기준으로 구성했습니다.
먼저 저장소를 만들고 소스를 푸시하세요. CI는 네 플랫폼의 바이너리를 번들링하고 테스트한 뒤 VSIX 아티팩트를 만듭니다.
`package.json`의 버전과 같은 태그(예: `v0.2.1`)를 푸시하면 네 플랫폼의 VSIX가 GitHub Release에 게시됩니다.

Marketplace 게시에는 별도의 publisher 등록과 인증이 필요합니다. `publisher` 값은 실제 등록한 ID와 일치시켜야 합니다.
이 프로젝트는 Marketplace 자동 게시나 인증 정보를 포함하지 않습니다.

## License

Apache License 2.0. See [LICENSE](LICENSE). Bundled OSSM core uses the same license.
