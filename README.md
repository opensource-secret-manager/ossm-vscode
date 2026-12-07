# OSSM for VS Code

OSSM CLI를 사용하는 VS Code 확장입니다. CLI를 함께 포함한 플랫폼별 VSIX를 설치하므로 별도 CLI 설치가 필요하지 않습니다.

## 지원 범위

Windows x64, macOS Apple Silicon / Intel, Linux x64 (glibc 2.35+).
확장은 워크스페이스가 있는 쪽에서 실행되므로 Remote SSH / WSL에서는 원격 OS에 맞는 패키지가 필요합니다.
브라우저 전용 가상 파일 시스템, Alpine Linux, Linux ARM64, Windows ARM64는 이번 버전에 포함하지 않습니다.

## 사용법

1. 프로젝트 폴더를 열고 명령 팔레트에서 `OSSM: Initialize Project` 실행
2. `OSSM: Register Secret` 또는 텍스트 선택 후 `OSSM: Register Selected Text`
3. 탐색기에서 파일·폴더를 우클릭해 `Preview Masking`, `Mask File or Folder`, `Restore File or Folder` 실행
4. `OSSM: List Registered Secrets`로 Output 패널에서 목록 확인

명령 팔레트의 마스킹 명령은 현재 편집 파일을 사용하며, 해당 파일이 없으면 선택한 워크스페이스 폴더를 사용합니다.
여러 프로젝트가 열려 있으면 활성 파일의 프로젝트를 사용하거나 선택 창을 표시합니다.
등록만으로 파일이 마스킹되지는 않습니다. 저장되지 않은 대상 파일이 있으면 먼저 저장 또는 변경 취소해야 합니다.
비밀값은 표준입력으로 CLI에 전달하며 등록 값과 인자를 로그에 남기지 않습니다.
목록의 1~2글자 비밀값은 CLI 정책에 따라 그대로 표시됩니다. 저장 파일은 평문입니다.

## 개발

Node.js 22 이상이 필요합니다. `package.json`의 `ossmCoreVersion`은 번들링할 코어 릴리스 버전입니다.

```sh
npm ci --ignore-scripts
npm run bundle-core -- win32-x64
npm test
npm run package -- --target win32-x64
```

타깃은 `win32-x64`, `darwin-arm64`, `darwin-x64`, `linux-x64` 중 하나입니다.
번들 스크립트는 고정된 버전의 실행 파일과 SHA256을 다운로드해 검증합니다. 코어 `v0.2.0` 릴리스가 먼저 게시되어야 합니다.

로컬 개발 시 `OSSM_LOCAL_BINARY` 환경 변수에 같은 OS·CPU의 `ossm` 실행 파일 절대 경로를 지정하면 다운로드 대신 사용합니다. 버전은 `ossmCoreVersion`과 같아야 합니다.
`npm run compile` 후 F5로 Extension Development Host를 실행할 수 있습니다.
CLI를 직접 지정하려면 사용자 설정의 `ossm.executablePath`에 OSSM 0.2.0 이상 실행 파일의 절대 경로를 넣습니다.

## 배포

GitHub 저장소 이름은 `opensource-secret-manager/ossm-vscode`를 기준으로 구성했습니다.
먼저 저장소를 만들고 소스를 푸시하세요. CI는 네 플랫폼의 바이너리를 번들링하고 테스트한 뒤 VSIX 아티팩트를 만듭니다.
`package.json`의 버전과 같은 태그(예: `v0.1.0`)를 푸시하면 네 플랫폼의 VSIX가 GitHub Release에 게시됩니다.

Marketplace 게시에는 별도의 publisher 등록과 인증이 필요합니다. `publisher` 값은 실제 등록한 ID와 일치시켜야 합니다.
이 프로젝트는 Marketplace 자동 게시나 인증 정보를 포함하지 않습니다.

## License

Apache License 2.0. See [LICENSE](LICENSE). Bundled OSSM core uses the same license.
