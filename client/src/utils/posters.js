import posterFallback from '../assets/poster-fallback.svg'
import horizonEchoesPoster from '../assets/posters/horizon-echoes.svg'
import monsoonExpressPoster from '../assets/posters/monsoon-express.svg'
import paperLanternsPoster from '../assets/posters/paper-lanterns.svg'

const SAMPLE_POSTER_BY_TITLE = {
  'horizon echoes': horizonEchoesPoster,
  'monsoon express': monsoonExpressPoster,
  'paper lanterns': paperLanternsPoster,
}

const PLACEHOLDER_PATH_MAP = {
  '/posters/horizon-echoes.jpg': horizonEchoesPoster,
  '/posters/monsoon-express.jpg': monsoonExpressPoster,
  '/posters/paper-lanterns.jpg': paperLanternsPoster,
}

export function resolveMoviePoster(movie) {
  if (!movie) return posterFallback

  const rawUrl = typeof movie.posterUrl === 'string' ? movie.posterUrl.trim() : ''
  const titleKey = typeof movie.title === 'string' ? movie.title.trim().toLowerCase() : ''

  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl)
      if (parsed.hostname === 'example.com' || parsed.hostname.endsWith('.example.com')) {
        if (PLACEHOLDER_PATH_MAP[parsed.pathname]) {
          return PLACEHOLDER_PATH_MAP[parsed.pathname]
        }
        if (SAMPLE_POSTER_BY_TITLE[titleKey]) {
          return SAMPLE_POSTER_BY_TITLE[titleKey]
        }
        return posterFallback
      }
      return rawUrl
    } catch {
      return SAMPLE_POSTER_BY_TITLE[titleKey] || posterFallback
    }
  }

  return SAMPLE_POSTER_BY_TITLE[titleKey] || posterFallback
}
