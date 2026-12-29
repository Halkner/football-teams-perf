import type { MetadataRoute } from 'next'

// A prévia só contém publicações simuladas. Nunca listar rotas privadas.
export default function sitemap(): MetadataRoute.Sitemap {
  return []
}
