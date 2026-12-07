// The one signature animation: the bill prints, the BONK coin drops into the till tray and comes out as USDC.
// Everything else only fades in a little as it scrolls into view.
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const till = document.getElementById('till')

  if (till) {
    if (reduced) {
      till.classList.add('printed', 'glow', 'paid')
    } else {
      const timers = []
      const at = (ms, fn) => timers.push(setTimeout(fn, ms))
      const play = () => {
        timers.splice(0).forEach(clearTimeout)
        till.classList.remove('printed', 'drop', 'glow', 'paid')
        void till.offsetWidth // restart the CSS animations
        at(250, () => till.classList.add('printed'))
        at(1900, () => till.classList.add('drop'))
        at(3050, () => till.classList.add('glow'))
        at(3300, () => till.classList.add('paid'))
        at(9500, play)
      }
      let started = false
      new IntersectionObserver(([e]) => {
        if (e.isIntersecting && !started) { started = true; play() }
      }, { threshold: 0.4 }).observe(till)
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) timers.splice(0).forEach(clearTimeout)
        else if (started) play()
      })
    }
  }

  const items = document.querySelectorAll('.rise')
  if (reduced || !('IntersectionObserver' in window)) items.forEach((el) => el.classList.add('in'))
  else {
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) }
    }), { threshold: 0.15 })
    items.forEach((el) => io.observe(el))
  }
})()
