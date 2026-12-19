import { Banner } from '@/components/ui/Banner';
import { STAGING_BANNER_TEXT } from '@/lib/staging/copy';

/**
 * D-429: the notice a staging copy shows at the top of every page, so nobody takes its test data for real data. It shows for the
 * exact value `staging` of MAKRAI_ENVIRONMENT and for nothing else: unset, `production`, `Staging` and ` staging` render nothing,
 * so a mistyped value is visible on the page instead of passing for a match.
 *
 * A server component with no client code. The variable is read when the page is rendered, not when it is built: a page that is
 * prerendered at build time (some public pages) carries whatever the build saw, and shows no notice on staging. Nothing here
 * opts a route into per-request rendering, because production's rendering must not change.
 *
 * `role="note"`, not `status` or `alert`: the notice is on the page from the first byte and never changes, so it is not a live
 * region (the kit's Banner adds none), and it is not a landmark either. It is one of the frame's three boxes before the shell, directly
 * after OfflineBanner's region; components/layout/shell.css reserves its row. From 1024 px on a signed-in page the
 * class `staging-notice` is what shell.css keys to: the notice takes the content column beside the rail, so the rail still starts
 * at the window's top. Ordinary flow content, nothing fixed or sticky, so it cannot cover the skip link or a focused control.
 */
export function StagingBanner() {
  if (process.env.MAKRAI_ENVIRONMENT !== 'staging') return null;
  return (
    <div role="note" className="staging-notice">
      <Banner kind="info">{STAGING_BANNER_TEXT}</Banner>
    </div>
  );
}
