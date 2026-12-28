// The static portfolio and the Jekyll layouts share one GA4 pageview setup.
(() => {
  if (location.origin !== 'https://paperworkstud.io') return
  const dnt = [navigator.doNotTrack, window.doNotTrack, navigator.msDoNotTrack]
  if (navigator.globalPrivacyControl || dnt.some(value => value === '1' || value === 'yes')) return

  const id = 'G-37L1535ZD0'
  const src = 'https://www.googletagmanager.com/gtag/js?id=' + id
  if (document.querySelector('script[src="' + src + '"]')) return
  window.dataLayer = window.dataLayer || []
  window.gtag = function () { window.dataLayer.push(arguments) }
  window.gtag('js', new Date())
  window.gtag('config', id)
  const tag = document.createElement('script')
  tag.async = true
  tag.src = src
  document.head.appendChild(tag)
})()
