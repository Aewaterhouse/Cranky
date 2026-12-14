import { h } from './dom'
import { showImage } from './ridePostcard'

/** A data URL as a PNG file to save or share. */
const photoFile = async (src: string, name: string) =>
  new File([await (await fetch(src)).blob()], `${name}.png`, { type: 'image/png' })

/**
 * The race photos (the bunch, the finale, the podium) as a strip on the results screen: a tap opens one with
 * Share and Save, and Share all hands them all to the share sheet at once, so they go onto the Strava activity
 * in a tap or two (Strava's API can't attach photos). Nothing when the race took none.
 */
export function photoStrip(photos: string[], name: string) {
  if (!photos.length) return ''
  const files = Promise.all(photos.map((src, i) => photoFile(src, `${name}-${i + 1}`)))
  const all = h(
    'button',
    { hidden: true, onclick: async () => navigator.share({ files: await files }).catch(() => {}) },
    'Share all',
  )
  void files.then(
    (f) => (all.hidden = !navigator.canShare?.({ files: f })),
    () => {},
  )
  return h(
    'div',
    { class: 'card res-photos' },
    h('h2', {}, 'Race photos', h('small', {}, ' for Strava or the group chat'), all),
    h(
      'div',
      { class: 'res-strip' },
      ...photos.map((src, i) =>
        h(
          'button',
          {
            class: 'res-shot',
            title: 'Save or share',
            onclick: async () => showImage((await files)[i], 'Race photo'),
          },
          h('img', { src, alt: `Race photo ${i + 1}` }),
        ),
      ),
    ),
  )
}
