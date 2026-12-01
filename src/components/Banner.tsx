import { bannerSpec } from '../lib/banners'

/** Version artwork as an absolutely positioned layer behind its parent's content (the parent needs position:relative; isolation:isolate). */
export function Banner({ mc }: { mc: string }) {
  return <div className="bannerbg" aria-hidden="true" style={bannerSpec(mc).style} />
}
