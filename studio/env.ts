export const apiVersion = process.env.SANITY_STUDIO_API_VERSION || '2026-08-15'

export const projectId = assertValue(
  process.env.SANITY_STUDIO_PROJECT_ID,
  'Missing environment variable: SANITY_STUDIO_PROJECT_ID',
)

export const dataset = assertValue(
  process.env.SANITY_STUDIO_DATASET,
  'Missing environment variable: SANITY_STUDIO_DATASET',
)

function assertValue(v: string | undefined, errorMessage: string): string {
  if (!v?.trim()) {
    throw new Error(errorMessage)
  }

  return v.trim()
}
