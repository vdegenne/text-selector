import '@mahmoodkhalil/material-web-3-demo/labs/gb/components/tooltip/md-gb-tooltip.js'
import { type TooltipElement } from '@mahmoodkhalil/material-web-3-demo/labs/gb/components/tooltip/tooltip-element.js'
import { html, render } from 'lit'

let tooltip: TooltipElement | undefined
let hideTimeout: ReturnType<typeof setTimeout> | undefined

function getTooltip(): TooltipElement {
	if (!tooltip) {
		tooltip = document.createElement('md-gb-tooltip')
		tooltip.variant = 'rich'
		tooltip.style.setProperty(
			'--container-color',
			'var(--md-sys-color-inverse-surface)',
		)
		tooltip.style.setProperty(
			'--supporting-text-color',
			'var(--md-sys-color-inverse-on-surface)',
		)
		// tooltip.style.setProperty('--subhead-color', '#ffffff')
	}

	return tooltip
}

export function showTooltip(
	content: string,
	anchor: HTMLElement | HTMLElement[],
) {
	if (Array.isArray(anchor)) {
		// anchor = anchor[Math.floor(anchor.length / 2)]
		anchor = anchor[Math.floor((anchor.length - 1) / 2)]
	}

	if (!anchor) return

	if (!anchor.id) {
		anchor.id = `tooltip-anchor-${crypto.randomUUID()}`
	}

	const tooltip = getTooltip()

	anchor.parentNode?.appendChild(tooltip)
	tooltip.htmlFor = anchor.id
	// tooltip.placement = 'below'
	// tooltip.textContent = content
	render(html`<span class="text-2xl">${content}</span>`, tooltip)
	tooltip.show()

	clearTimeout(hideTimeout)
	hideTimeout = setTimeout(hideTooltip, 3000)
}

export function hideTooltip() {
	clearTimeout(hideTimeout)
	hideTimeout = undefined

	tooltip?.hide()
}
