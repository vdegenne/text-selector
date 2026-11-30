import { $ } from 'html-vision'
import { app } from './app-shell/app-shell.js'
import { fullscreenElement } from './fullscreen-element.js'
import { openInLocalhost, translateSelection } from './functions.js'
import { openSettingsDialog } from './imports.js'
import { toast } from './snackbar.js'
import { store } from './store.js'

const inputNames = ['INPUT', 'TEXTAREA', 'MD-FILLED-TEXT-FIELD']
export function eventIsFromInput(event: Event) {
	return (event.composedPath() as HTMLElement[]).some((el) => {
		return (
			inputNames.includes(el.tagName) || el.hasAttribute?.('contenteditable')
		)
	})
}

window.addEventListener('keypress', async (event: KeyboardEvent) => {
	// console.log(event)

	if (event.altKey || event.ctrlKey) {
		return
	}

	if (eventIsFromInput(event)) {
		return
	}

	const button = $(`[key="${event.key}"]`)
	if (button) {
		button?.click()
		return
	}

	switch (event.key) {
		case 'd':
			// ;(await getThemeStore()).toggleMode()
			break
		case 's':
			openSettingsDialog()
			break

		case 't':
			translateSelection()
			break

		case 'l':
			openInLocalhost()
			break

		case 'g':
			store['jaTTS'] = 'gemini'
			toast('TTS changed to Gemini')
			break
		case 'v':
			store['jaTTS'] = 'voicevox'
			toast('TTS changed to VOICEVOX')
			break
	}
})

window.addEventListener('focus', () => {
	if (store.closeFullScreenOnWindowFocus) {
		if (
			store.fullscreenPreventClosingWhenFullSelection &&
			app.mainPage.highlighter.isFullyHighlighted
		)
			return

		fullscreenElement.open = false
	}
})

window.addEventListener('voice-recorder-submit', async (event: Event) => {
	const { input, mode } = (event as CustomEvent).detail
	if (input && mode === 0) {
		app.mainPage.search(input)
		// const {store} = await import('./store.js')
		// store.search = input
	}
})
