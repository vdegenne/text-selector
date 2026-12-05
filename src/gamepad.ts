import { ReactiveController } from '@snar/lit'
import {
	googleImagesOpen,
	googleImagesUrl,
	googleTranslateOpen,
	japaneseSentenceBreakerOpen,
	lensHistoryOpen,
	lensHistoryUrl,
	siteDexOpen,
	weblioOpen,
} from '@vdegenne/links'
import { MGamepad, MiniGamepad, Mode } from '@vdegenne/mini-gamepad'
import { hasSomeJapanese } from 'asian-regexps'
import { state } from 'lit/decorators.js'
import { app } from './app-shell/app-shell.js'
import { fullscreenElement } from './fullscreen-element.js'
import { closeTab } from './functions.js'
import {
	downRepeater,
	leftNextRepeater,
	leftPrevRepeater,
	rightDownRepeater,
	rightNextRepeater,
	rightPrevRepeater,
	rightUpRepeater,
	upRepeater,
} from './gamepad-repeaters.js'
import { kuromoji } from './kuromoji/index.js'
import { getMainPage } from './pages/index.js'
import { toast } from './snackbar.js'
import { store } from './store.js'
import { showTooltip } from './tool-tip.js'
import { translate } from './translate.js'
import { voicevoxProxy } from './tts.js'
import { copyToClipboard, isValidUrl, japsyndexOpen } from './utils.js'
import { toggleSaveWord } from './words-client.js'

class GamepadController extends ReactiveController {
	@state() gamepad: MGamepad | undefined

	constructor() {
		super()
		const minigp = new MiniGamepad({
			// pollSleepMs: 900,
			focusDeadTimeMs: 100,
			axesThreshold: 0.5,
			debug: true,
		})
		minigp.onConnect(async (gamepad) => {
			const initDate = Date.now()
			this.gamepad = gamepad
			const map = gamepad.mapping
			const loadTime = Date.now()
			const {
				LEFT_STICK_UP: lup,
				LEFT_STICK_DOWN: ldown,
				LEFT_STICK_LEFT: lleft,
				LEFT_STICK_RIGHT: lright,
				LEFT_STICK_PRESS: lpress,
				RIGHT_STICK_UP: rup,
				RIGHT_STICK_DOWN: rdown,
				RIGHT_STICK_LEFT: rleft,
				RIGHT_STICK_RIGHT: rright,
				RIGHT_STICK_PRESS: rpress,
				LEFT_BUTTONS_TOP: dpadup,
				LEFT_BUTTONS_BOTTOM: dpaddown,
				LEFT_BUTTONS_LEFT: dpadleft,
				LEFT_BUTTONS_RIGHT: dpadright,
				RIGHT_BUTTONS_BOTTOM: a,
				RIGHT_BUTTONS_RIGHT: b,
				RIGHT_BUTTONS_LEFT: x,
				RIGHT_BUTTONS_TOP: y,
				L1: l1,
				L2: l2,
				R1: r1,
				R2: r2,
				MIDDLE_LEFT: back,
				MIDDLE_RIGHT: start,
				MIDDLE_BOTTOM: screenshot,
				MIDDLE_TOP: guide,
			} = map

			let execute = true

			window.addEventListener(
				'voice-recorder-open',
				() => (gamepad.enabled = false),
			)
			window.addEventListener(
				'voice-recorder-close',
				() => (gamepad.enabled = true),
			)
			// Make sure we stop all repeaters when we leave the page.
			window.addEventListener('blur', () => {
				leftPrevRepeater.stop()
				leftNextRepeater.stop()
				rightPrevRepeater.stop()
				rightNextRepeater.stop()
				rightUpRepeater.stop()
				rightDownRepeater.stop()
			})

			gamepad.for(lpress).before(({ mode }) => {
				switch (mode) {
					case Mode.PRIMARY:
						getMainPage()?.addCurrentSelectionToJpSynDex()
						break
					case Mode.SECONDARY:
						getMainPage()?.copySelectionToClipBoard()
						break
					case Mode.TERTIARY:
						const content = app.mainPage.getContent()
						if (content) {
							const message = `[${content}]`
							copyToClipboard(message, message)
						}
						break
				}
			})

			gamepad
				.for(lleft)
				.before(({ mode }) => {
					leftPrevRepeater.start(mode)
				})
				.after(() => {
					leftPrevRepeater.stop()
				})

			gamepad
				.for(lright)
				.before(({ mode }) => {
					leftNextRepeater.start(mode)
				})
				.after(() => {
					leftNextRepeater.stop()
				})

			gamepad
				.for(lup)
				.before(({ mode }) => {
					upRepeater.start(mode)
				})
				.after(() => {
					upRepeater.stop()
				})
			gamepad
				.for(ldown)
				.before(({ mode }) => {
					downRepeater.start(mode)
				})
				.after(() => {
					downRepeater.stop()
				})

			gamepad.for(x).before(({ mode }) => {
				// To avoid running this on page call
				// TODO: this is annoying should prob find another method
				//	Maybe check the after event.
				if (Date.now() - initDate < 70) {
					return
				}

				switch (mode) {
					case Mode.NORMAL:
						leftNextRepeater.stop()
						leftPrevRepeater.stop()
						// rightNextRepeater.stop()
						// rightPrevRepeater.stop()
						app.mainPage.expandHighlight()
						break
					case Mode.PRIMARY:
						app.mainPage.selectAll()
				}
			})

			gamepad
				.for(rleft)
				.on(({ mode }) => {
					if (mode === Mode.SECONDARY) {
						// store.fontSizePx--
					}
				})
				.before(({ mode }) => {
					rightPrevRepeater.start(mode)
				})
				.after(() => {
					rightPrevRepeater.stop()
				})
			gamepad
				.for(rright)
				.on(({ mode }) => {
					if (mode === Mode.SECONDARY) {
						// store.fontSizePx++
					}
				})
				.before(({ mode }) => {
					rightNextRepeater.start(mode)
				})
				.after(() => {
					rightNextRepeater.stop()
				})
			gamepad
				.for(rup)
				.before(({ mode }) => {
					if (mode === Mode.SECONDARY) {
						getMainPage()?.highlighter.highlight(0)
					} else {
						rightUpRepeater.start(mode)
					}
				})
				.after(() => {
					rightUpRepeater.stop()
				})
			gamepad
				.for(rdown)
				.before(({ mode }) => {
					if (mode === Mode.SECONDARY) {
						getMainPage()?.highlighter.highlightLast()
					} else {
						rightDownRepeater.start(mode)
					}
				})
				.after(() => {
					rightDownRepeater.stop()
				})

			gamepad.for(a).before(({ mode }) => {
				switch (mode) {
					case Mode.NORMAL:
						// const {highlightIndexStart, highlightIndexEnd} =
						// 	getMainPage()?.highlighter?.getInfo() ?? {}
						// const params = new URLSearchParams(window.location.search)
						if (
							!fullscreenElement.open
							// params.has('full') &&
							// highlightIndexStart === 0 &&
							// highlightIndexEnd === store.input.length - 1
						) {
							// window.close()
							// closeTab()
						} else {
							fullscreenElement.close()
						}
						break
				}
			})

			gamepad.for(b).before(({ mode }) => {
				switch (mode) {
					case Mode.NORMAL:
						const content = app.mainPage.getContent()
						if (content) {
							if (isValidUrl(content)) {
								window.open(content, '_blank')
							} else if (content.startsWith('@')) {
								window.open(
									`https://x.com/${encodeURIComponent(content.slice(1))}`,
									'_blank',
								)
							} else if (content.startsWith('#')) {
								window.open(
									`https://x.com/hashtag/${encodeURIComponent(content.slice(1))}`,
									'_blank',
								)
							} else if (content.startsWith('$')) {
								window.open(`https://x.com/search?q=${content}`, '_blank')
							}
						}
						break
				}
			})

			gamepad.for(dpadleft).before(({ mode }) => {
				switch (mode) {
					case Mode.NORMAL:
						const content = app.mainPage.getContent()
						if (content) {
							if (hasSomeJapanese(content)) {
								weblioOpen(content)
							}
						}
						break
					case Mode.PRIMARY:
						// Trick to avoid trigger this event on page open
						if (Date.now() - loadTime > 70) {
							app.mainPage.openChatGPTSelector()
						}
						break
					case Mode.TERTIARY:
						break
				}
			})

			gamepad.for(dpadright).before(async ({ mode }) => {
				const { content } = app.mainPage.highlighter.getInfo()
				switch (mode) {
					case Mode.NORMAL:
						app.mainPage.openCNRTLOrJisho()
						// app.mainPage.toastHiragana()
						break
					case Mode.PRIMARY:
						app.mainPage.openCNRTLOrJisho()
						break
					case Mode.SECONDARY:
						japaneseSentenceBreakerOpen(content)
						break
				}
			})

			gamepad.for(dpadup).before(async ({ mode }) => {
				const { content } = app.mainPage.highlighter.getInfo()
				if (!content) return

				switch (mode) {
					case Mode.NORMAL:
						// translateSelection()
						// googleTranslateOpen(content, 'french')
						try {
							const translation = await translate(content, '', 'fr')
							if (translation) {
								toast({ message: translation, duration: 9000 })
							}
						} catch (err) {
							toast(err)
						}
						break
					case Mode.PRIMARY:
						japsyndexOpen(content)
						break
					case Mode.TERTIARY:
						googleTranslateOpen(content, 'french')
						break
				}
			})

			gamepad.for(dpaddown).before(({ mode }) => {
				const { content } = app.mainPage.highlighter.getInfo()
				if (content) {
					switch (mode) {
						case Mode.NORMAL:
							if (
								store.mostHighlightedOpenInSameTab &&
								app.mainPage.isMostHighlighted()
							) {
								window.location.href = googleImagesUrl(content)
							} else {
								googleImagesOpen(content)
							}
							break
						case Mode.PRIMARY:
							if (
								store.mostHighlightedOpenInSameTab &&
								app.mainPage.isMostHighlighted()
							) {
								// window.location.href = lazyMapUrl(content)
								window.location.href = lensHistoryUrl(content)
							} else {
								// lazyMapOpen(content)
								lensHistoryOpen(content, true)
							}
							break
					}
				}
			})

			gamepad.for(l1).before(async ({ mode }) => {
				const { content } = app.mainPage.highlighter.getInfo()
				switch (mode) {
					case Mode.NORMAL:
						app.mainPage.speakSelection()
						// app.mainPage.toastHiragana()
						const { highlightElements } = app.mainPage.highlighter.getInfo()
						if (highlightElements) {
							kuromoji.toHiragana(content).then((hiragana) => {
								if (hiragana !== content && highlightElements.length) {
									showTooltip(hiragana, highlightElements)
								}
							})
						}
						break

					case Mode.PRIMARY:
						if (content) {
							// youtubeSearchOpen(`${content} prononciation`)
							siteDexOpen(content)
						}
						break
					case Mode.SECONDARY:
						const lang = store.lang
						if (
							lang === 'ja' &&
							store.jaTTS === 'voicevox'
							// !store.voicevoxRandom
						) {
							// TODO:
							const speakers = await voicevoxProxy.getSpeakers()
							speakers.find((s) => s.name === '')

							// if (store.voicevoxRandom) {
							const randomSpeaker =
								speakers[Math.floor(Math.random() * speakers.length)]
							const randomStyle =
								randomSpeaker.styles[
									Math.floor(Math.random() * randomSpeaker.styles.length)
								]
							store.voicevoxVoiceId = randomStyle.id
							// }
						}
						if (
							(lang === 'en' && store.enTTS === 'kokoro') ||
							(lang === 'ja' && store.jaTTS === 'kokoro') ||
							(lang === 'fr' && store.frTTS === 'kokoro')
						) {
							// store[`kokoro${lang as Language}VoiceId`] =
							// 	kokoro.getRandomVoiceId({
							// 		lang: store.lang,
							// 		exclude: [],
							// 	})

							// availableVoices[lang].
						}
						app.mainPage.speakSelection()
						break
					case Mode.TERTIARY:
				}
			})

			gamepad.for(r1).before(({ mode }) => {
				switch (mode) {
					case Mode.NORMAL:
						if (fullscreenElement.open) {
							store.fullScreenShowHiragana = !store.fullScreenShowHiragana
						} else {
							// TODO: fix
							// toast(store.cycleLangs())
						}
						break

					case Mode.PRIMARY:
						if (store.jaTTS === 'gemini') {
							store.jaTTS = 'voicevox'
							toast('TTS changed to VOICEVOX')
						} else if (store.jaTTS === 'voicevox') {
							store.jaTTS = 'gemini'
							toast('TTS changed to Gemini')
						}
						break
					case Mode.SECONDARY:
						store.cycleThroughFontFamilies()
						break
					case Mode.TERTIARY:
				}
			})

			gamepad.for(y).before(({ mode }) => {
				switch (mode) {
					case Mode.NORMAL:
						if (
							fullscreenElement.open === false ||
							app.mainPage.highlighter.isFullyHighlighted
						) {
							// window.close()
							closeTab()
						} else {
							fullscreenElement.close()
						}
						break
					case Mode.PRIMARY:
						const { content } = app.mainPage.highlighter.getInfo()
						if (content) {
							toggleSaveWord(store.lang, content)
							// store.toggleFavorite(content)
						}
						break
				}
			})

			gamepad.for(back).before(({ mode }) => {
				switch (mode) {
					case Mode.NORMAL:
						const { content } = app.mainPage.highlighter.getInfo()
						if (content) {
							fullscreenElement.show(content)
						}
						break
				}
			})
		})
	}
}

export const gamepadCtrl = new GamepadController()
