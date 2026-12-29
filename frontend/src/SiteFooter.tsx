import ReleaseVersion from './ReleaseVersion'

export default function SiteFooter({ releaseVersion }: { releaseVersion?: string }) {
  return (
    <footer className="site-footer">
      <a href="https://www.instagram.com/matheusadriano7" target="_blank" rel="noreferrer">
        Matheus Adriano Martins ↗
      </a>
      {releaseVersion && <ReleaseVersion version={releaseVersion} />}
    </footer>
  )
}
