import '../src/scratch/scratch'
import type { Scratch } from '../src/scratch/scratch'

const REVEAL_THRESHOLD = 75
const START_TEXT = `Scratch at least ${REVEAL_THRESHOLD}% to reveal the code, or use the button.`

function required<T extends Element> (selector: string): T {
  const element = document.querySelector<T>(selector)
  if (element === null) throw new Error(`Missing demo element: ${selector}`)
  return element
}

const card = required<Scratch>('#card')
const prize = required<HTMLElement>('#prize')
const promoCode = required<HTMLElement>('#prize-code').textContent.trim()
const progress = required<HTMLProgressElement>('#progress')
const progressText = required<HTMLElement>('#progress-text')
const status = required<HTMLElement>('#status')
const revealButton = required<HTMLButtonElement>('#reveal')
const restartButton = required<HTMLButtonElement>('#restart')

let revealed = false

function showProgress (percentage: number): void {
  progress.value = percentage
  progressText.textContent = `${percentage}%`
}

function setAriaDisabled (button: HTMLButtonElement, disabled: boolean): void {
  button.setAttribute('aria-disabled', String(disabled))
}

function reveal (): void {
  if (revealed) return
  revealed = true
  card.clearArea()
  showProgress(100)
  prize.removeAttribute('aria-hidden')
  status.textContent = `Revealed: ${promoCode}. This code is fictional.`
  setAriaDisabled(revealButton, true)
}

function coverAgain (): void {
  revealed = false
  card.fillArea()
  showProgress(0)
  prize.setAttribute('aria-hidden', 'true')
  status.textContent = START_TEXT
  setAriaDisabled(revealButton, false)
}

card.addEventListener('percentage-update', ({ detail }) => {
  if (revealed) return
  showProgress(detail)
  if (detail >= REVEAL_THRESHOLD) reveal()
})

revealButton.addEventListener('click', reveal)
restartButton.addEventListener('click', coverAgain)

showProgress(0)
status.textContent = START_TEXT
