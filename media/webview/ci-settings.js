const vscode = acquireVsCodeApi()
const config = JSON.parse(document.getElementById('warpengine-config').textContent)
const texts = config.texts
const form = document.getElementById('form')
const problemList = document.getElementById('problems')
const status = document.getElementById('status')
const buttons = ['save', 'check'].map((id) => document.getElementById(id))
const inputs = {}

function element(tag, className, text) {
  const item = document.createElement(tag)
  if (className) item.className = className
  if (text !== undefined) item.textContent = text
  return item
}

function choiceField(field, value) {
  const select = element('select')
  for (const option of ['', ...field.values]) {
    const item = element('option', null, option || texts.notSet)
    item.value = option
    select.appendChild(item)
  }
  if (value && !field.values.includes(value)) {
    const item = element('option', null, value)
    item.value = value
    select.appendChild(item)
  }
  select.value = value
  return { node: select, read: () => select.value }
}

function multiField(field, value) {
  const chosen = value ? value.split(' ') : []
  const box = element('div', 'choices')
  const checks = field.values.map((option) => {
    const label = element('label')
    const check = element('input')
    check.type = 'checkbox'
    check.value = option
    check.checked = chosen.includes(option)
    label.append(check, document.createTextNode(option))
    box.appendChild(label)
    return check
  })
  const extra = chosen.filter((option) => !field.values.includes(option))
  return { node: box, read: () => [...checks.filter((check) => check.checked).map((check) => check.value), ...extra].join(' ') }
}

function namesField(field, value) {
  const input = element('input')
  input.type = 'text'
  input.value = value
  input.placeholder = field.max ? `${texts.names} (${texts.atMost.replace('{0}', field.max)})` : texts.names
  return { node: input, read: () => input.value.trim().split(/\s+/).filter(Boolean).join(' ') }
}

function field(spec) {
  const value = config.values[spec.key] || ''
  const wrap = element('div', 'field')
  const caption = element('label', 'caption', spec.caption)
  caption.appendChild(element('span', 'key', spec.key))
  wrap.appendChild(caption)
  if (spec.help) wrap.appendChild(element('span', 'hint', spec.help))
  const input = spec.kind === 'multi' ? multiField(spec, value) : spec.kind === 'names' ? namesField(spec, value) : choiceField(spec, value)
  input.node.id = `field-${spec.key}`
  caption.htmlFor = input.node.id
  wrap.appendChild(input.node)
  const problem = element('div', 'field-problem')
  wrap.appendChild(problem)
  inputs[spec.key] = { ...input, problem }
  return wrap
}

function section(spec) {
  const set = element('fieldset')
  set.appendChild(element('legend', null, spec.title))
  for (const item of spec.fields) set.appendChild(field(item))
  return set
}

function unknownSection() {
  const keys = Object.keys(config.unknown)
  if (keys.length === 0) return null
  const set = element('fieldset')
  set.appendChild(element('legend', null, texts.unknown))
  for (const key of keys) {
    const wrap = element('div', 'field')
    wrap.appendChild(element('label', 'caption', `${key}: ${config.unknown[key]}`))
    const problem = element('div', 'field-problem')
    wrap.appendChild(problem)
    inputs[key] = { node: null, read: null, problem }
    set.appendChild(wrap)
  }
  return set
}

function showProblems(problems) {
  problemList.textContent = ''
  for (const input of Object.values(inputs)) {
    input.problem.textContent = ''
    if (input.node) input.node.classList.remove('invalid')
  }
  const general = []
  for (const problem of problems) {
    const input = problem.key ? inputs[problem.key] : null
    if (!input) {
      general.push(problem.text)
      continue
    }
    input.problem.textContent = input.problem.textContent ? `${input.problem.textContent} · ${problem.text}` : problem.text
    if (input.node) input.node.classList.add('invalid')
  }
  if (general.length === 0) return
  const list = element('ul')
  for (const text of general) list.appendChild(element('li', null, text))
  problemList.appendChild(list)
}

function values() {
  const result = {}
  for (const [key, input] of Object.entries(inputs)) if (input.read) result[key] = input.read()
  return result
}

function send(type) {
  for (const button of buttons) button.disabled = true
  status.textContent = texts.checking
  vscode.postMessage({ type, values: values() })
}

function reply(message) {
  for (const button of buttons) button.disabled = false
  showProblems(message.problems || [])
  const parts = []
  if (message.saved) parts.push(message.checked ? texts.saved : texts.notChecked)
  if (message.checked && (message.problems || []).length === 0) parts.push(texts.accepted)
  status.textContent = parts.join(' ')
}

for (const spec of config.sections) form.appendChild(section(spec))
const unknown = unknownSection()
if (unknown) form.appendChild(unknown)
showProblems(config.problems)
window.addEventListener('message', (event) => {
  if (event.data.type === 'reply') reply(event.data)
  if (event.data.type === 'failure') {
    for (const button of buttons) button.disabled = false
    status.textContent = event.data.text
  }
})
document.getElementById('save').onclick = () => send('save')
document.getElementById('check').onclick = () => send('check')
document.getElementById('source').onclick = () => vscode.postMessage({ type: 'source' })
