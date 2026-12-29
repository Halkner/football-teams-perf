export default function ReleaseVersion({ version }: { version: string }) {
  return <small className="release-version" data-app-version={version} aria-label={'Versão ' + version}>
    v{version}
  </small>
}
