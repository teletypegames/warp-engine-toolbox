(function () {
  const vscode = acquireVsCodeApi()
  const tabs = Array.from(document.querySelectorAll('[data-tab]'))
  const show = (id) => {
    const chosen = tabs.some((tab) => tab.getAttribute('data-tab') === id) ? id : tabs[0]?.getAttribute('data-tab')
    for (const tab of tabs) tab.setAttribute('aria-selected', String(tab.getAttribute('data-tab') === chosen))
    for (const panel of document.querySelectorAll('[data-panel]')) panel.hidden = panel.getAttribute('data-panel') !== chosen
    vscode.setState({ ...(vscode.getState() ?? {}), tab: chosen })
  }
  show(document.body.dataset.startTab || vscode.getState()?.tab)
  document.addEventListener('click', (event) => {
    if (event.target instanceof HTMLDialogElement) { event.target.close(); return }
    const tab = event.target instanceof Element ? event.target.closest('[data-tab]') : null
    if (tab) { show(tab.getAttribute('data-tab')); return }
    const toggle = event.target instanceof Element ? event.target.closest('[data-dialog],[data-close]') : null
    if (toggle) {
      const id = toggle.getAttribute('data-dialog')
      if (id) document.getElementById(id)?.showModal()
      else toggle.closest('dialog')?.close()
      return
    }
    const target = event.target instanceof Element ? event.target.closest('[data-command],[data-open],[data-url]') : null
    if (!target) return
    event.preventDefault()
    const command = target.getAttribute('data-command')
    const open = target.getAttribute('data-open')
    if (command) vscode.postMessage({ type: 'command', command })
    else if (open) vscode.postMessage({ type: 'openProject', name: open })
    else vscode.postMessage({ type: 'open', url: target.getAttribute('data-url') })
  })
})()
