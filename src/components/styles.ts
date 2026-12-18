import { css } from "lit";

/**
 * The card of every task, as @webwriter/tasks draws it. The Shoelace design tokens apply when the document has
 * them (as with @webwriter/tasks loaded); the fallbacks are their default values.
 */
export const cardStyles = css`
	:host {
		display: block;
		position: relative;
		box-sizing: border-box;
		container-type: inline-size;
		min-width: min(300px, 100%);
		max-width: 2100px;
		padding: var(--sl-spacing-small, 0.75rem) var(--sl-spacing-medium, 1rem);
		border: 1px solid var(--quiz-card-border);
		border-radius: var(--quiz-card-radius);
		background: var(--math-surface);
		color: var(--ww-text-color, inherit);
		font-family: var(--ww-font-family, inherit);
		print-color-adjust: exact;

		--math-surface: var(--ww-surface, var(--sl-color-neutral-0, Canvas));
		--math-input-surface: var(--sl-input-background-color, var(--math-surface));
		--quiz-card-border: var(--ww-border-color, var(--sl-color-neutral-200, #e4e4e7));
		--quiz-card-radius: calc(var(--sl-border-radius-large, 0.5rem) * 1.5);
		--quiz-muted: var(--sl-color-neutral-600, #52525b);
		--math-primary: var(--sl-color-primary-700, #0369a1);
		--math-primary-soft: var(--sl-color-primary-50, color-mix(in srgb, var(--math-primary) 8%, var(--math-surface)));
		--math-success: var(--ww-success, var(--sl-color-success-700, #15803d));
		--math-success-soft: var(--sl-color-success-50, color-mix(in srgb, var(--math-success) 8%, var(--math-surface)));
		--math-warning: var(--ww-warning, var(--sl-color-warning-700, #b45309));
		--math-warning-soft: var(--sl-color-warning-50, color-mix(in srgb, var(--math-warning) 10%, var(--math-surface)));
		--math-danger: var(--ww-danger, var(--sl-color-danger-700, #b91c1c));
		--math-danger-soft: var(--sl-color-danger-50, color-mix(in srgb, var(--math-danger) 8%, var(--math-surface)));
		--math-input-border: var(--sl-input-border-color, var(--ww-border-color, #d4d4d8));
		--math-radius: var(--sl-border-radius-medium, 0.25rem);
	}

	/* The optional Tasks package supplies Shoelace colors. A standalone
	   problem also follows the document when the color scheme changes. */
	@supports (color: light-dark(black, white)) {
		:host {
			--quiz-muted: var(--sl-color-neutral-600, light-dark(#52525b, #bfc6ce));
			--math-primary: var(--sl-color-primary-700, light-dark(#0369a1, #7dd3fc));
			--math-success: var(--ww-success, var(--sl-color-success-700, light-dark(#15803d, #86efac)));
			--math-warning: var(--ww-warning, var(--sl-color-warning-700, light-dark(#b45309, #fcd34d)));
			--math-danger: var(--ww-danger, var(--sl-color-danger-700, light-dark(#b91c1c, #fca5a5)));
		}
	}

	:host([hidden]) {
		display: none;
	}

	/* A figure, such as a coordinate plane in display mode, and a part of a problem have no card. */
	:host(:state(display)),
	:host(:state(part)) {
		padding: 0;
		border-color: transparent;
		background: none;
	}

	.part {
		display: grid;
		gap: var(--sl-spacing-x-small, 0.5rem);
		margin-block: var(--sl-spacing-small, 0.75rem);
	}

	.type-switch {
		max-inline-size: min(12rem, 100%);
		padding: 0.1rem 0.25rem;
		border: 1px solid var(--sl-color-neutral-300, #d4d4d8);
		border-radius: var(--sl-border-radius-small, 3px);
		background: var(--math-surface);
		color: inherit;
		font: inherit;
		font-size: var(--sl-font-size-x-small, 0.75rem);
	}

	.figure {
		display: grid;
		gap: var(--sl-spacing-2x-small, 0.25rem);
		margin: 0;

		figcaption {
			color: var(--quiz-muted);
			font-size: var(--sl-font-size-small, 0.875rem);
			text-align: center;
		}

		slot[name="prompt"]::slotted(*) {
			margin: 0;
		}
	}

	:host(:state(task-required-warning)) {
		border-color: var(--sl-color-warning-500, #f59e0b);
		box-shadow: 0 0 0 3px var(--sl-color-warning-100, var(--math-warning-soft));
	}

	*,
	*::before,
	*::after {
		box-sizing: border-box;
	}

	.card {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--sl-spacing-small, 0.75rem);
		-webkit-user-select: none;
		user-select: none;

		&:focus {
			outline: none;
		}
	}

	slot,
	input,
	textarea,
	.selectable {
		-webkit-user-select: text;
		user-select: text;
	}

	:focus-visible {
		outline: var(--sl-focus-ring-width, 3px) solid var(--sl-focus-ring-color, hsl(198.6 88.7% 48.4% / 40%));
		outline-offset: 1px;
	}

	.quiz-header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		min-block-size: 1lh;
		gap: var(--sl-spacing-3x-small, 0.125rem) var(--sl-spacing-x-small, 0.5rem);
		font-size: var(--sl-font-size-small, 0.875rem);
		color: var(--quiz-muted);
		font-variant-numeric: tabular-nums;

		.title {
			min-inline-size: 0;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}

		.edit-buttons {
			display: flex;
			flex-wrap: wrap;
			min-inline-size: 0;
			max-inline-size: 100%;
			gap: var(--sl-spacing-2x-small, 0.25rem);
			margin-inline-start: auto;
		}
	}

	.badge {
		display: inline-flex;
		align-items: center;
		gap: 0.25em;
		padding: 0 0.5em;
		border-radius: 999px;
		background: var(--sl-color-neutral-100, color-mix(in srgb, CanvasText 6%, var(--math-surface)));
		color: var(--sl-color-neutral-700, CanvasText);
		font-size: var(--sl-font-size-x-small, 0.75rem);
		white-space: nowrap;
	}

	.badge.warning {
		background: var(--sl-color-warning-100, var(--math-warning-soft));
		color: var(--math-warning);
	}

	.task-prompt {
		font-size: 1.0625em;
		font-weight: var(--sl-font-weight-semibold, 600);
		line-height: var(--sl-line-height-dense, 1.4);

		slot[name="prompt"]::slotted(*) {
			display: block;
			min-height: 1.25em;
			margin: 0;
		}
	}

	::slotted(img),
	::slotted(video) {
		max-width: 100%;
		height: auto;
	}

	button {
		font: inherit;
	}

	.button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.35em;
		min-block-size: 2rem;
		padding: 0 var(--sl-spacing-small, 0.75rem);
		border: 1px solid var(--math-input-border);
		border-radius: var(--math-radius);
		background: var(--math-surface);
		color: var(--sl-color-neutral-700, CanvasText);
		font-size: var(--sl-font-size-small, 0.875rem);
		font-weight: var(--sl-font-weight-semibold, 600);
		cursor: pointer;

		&:hover:not(:disabled) {
			border-color: var(--sl-color-primary-300, #7dd3fc);
			background: var(--math-primary-soft);
			color: var(--math-primary);
		}

		&:disabled {
			cursor: not-allowed;
			opacity: 0.5;
		}

		&.primary {
			border-color: var(--math-primary);
			background: var(--math-primary);
			color: var(--math-surface);

			&:hover:not(:disabled) {
				background: var(--sl-color-primary-500, #0ea5e9);
				color: var(--math-surface);
			}
		}

		&.small {
			min-block-size: max(24px, 1.5rem);
			padding: 0 var(--sl-spacing-x-small, 0.5rem);
			font-size: var(--sl-font-size-x-small, 0.75rem);
			font-weight: var(--sl-font-weight-normal, 400);
		}

		&.text {
			border-color: transparent;
			background: none;
		}
	}

	.field {
		min-block-size: 2.25rem;
		padding: 0 var(--sl-spacing-small, 0.75rem);
		border: 1px solid var(--math-input-border);
		border-radius: var(--math-radius);
		background: var(--math-input-surface);
		color: inherit;
		font: inherit;

		&:focus-visible {
			outline: var(--sl-focus-ring-width, 3px) solid var(--sl-focus-ring-color, hsl(198.6 88.7% 48.4% / 40%));
			border-color: var(--sl-input-border-color-focus, #0ea5e9);
		}

		&.correct {
			border-color: var(--math-success);
			background: var(--math-success-soft);
		}

		&.wrong {
			border-color: var(--math-danger);
			background: var(--math-danger-soft);
		}
	}

	.answer {
		display: flex;
		flex-direction: column;
		gap: var(--sl-spacing-x-small, 0.5rem);
		min-inline-size: 0;
	}

	.helper {
		margin: 0;
		color: var(--quiz-muted);
		font-size: var(--sl-font-size-small, 0.875rem);
	}

	.box {
		display: grid;
		gap: var(--sl-spacing-2x-small, 0.25rem);
		padding: var(--sl-spacing-x-small, 0.5rem) var(--sl-spacing-small, 0.75rem);
		border-radius: var(--math-radius);
		background: var(--sl-color-neutral-50, var(--math-surface));
		border: 1px solid var(--quiz-card-border);

		.box-head {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: var(--sl-spacing-x-small, 0.5rem);
			color: var(--quiz-muted);
			font-size: var(--sl-font-size-x-small, 0.75rem);
			font-weight: var(--sl-font-weight-semibold, 600);
			text-transform: uppercase;
			letter-spacing: 0.03em;

			.helper {
				font-weight: normal;
				text-transform: none;
				letter-spacing: normal;
			}

			.button {
				margin-inline-start: auto;
				text-transform: none;
				letter-spacing: normal;
			}
		}

		::slotted(*) {
			display: block;
		}
	}

	.hint-box {
		background: var(--math-warning-soft);
		border-color: var(--sl-color-warning-200, color-mix(in srgb, var(--math-warning) 24%, var(--math-surface)));
	}

	.hint-steps > * {
		margin: 0;
	}

	.hint-steps > * + * {
		margin-block-start: var(--sl-spacing-x-small, 0.5rem);
		padding-block-start: var(--sl-spacing-x-small, 0.5rem);
		border-block-start: 1px dashed var(--sl-color-warning-200, color-mix(in srgb, var(--math-warning) 24%, var(--math-surface)));
	}

	.task-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--sl-spacing-x-small, 0.5rem);
		min-block-size: 2rem;

		.task-progress {
			color: var(--quiz-muted);
			font-size: var(--sl-font-size-small, 0.875rem);
			font-variant-numeric: tabular-nums;
		}

		.unanswered {
			color: var(--math-warning);
			font-size: var(--sl-font-size-small, 0.875rem);
		}
	}

	.result {
		--result-color: var(--sl-color-neutral-700, CanvasText);
		display: grid;
		gap: var(--sl-spacing-2x-small, 0.25rem);
		padding-block-start: var(--sl-spacing-small, 0.75rem);
		border-block-start: 1px solid var(--quiz-card-border);
		overflow-wrap: anywhere;

		&[data-state="correct"] {
			--result-color: var(--math-success);
		}

		&[data-state="partial"] {
			--result-color: var(--math-warning);
		}

		&[data-state="incorrect"] {
			--result-color: var(--math-danger);
		}
	}

	.result-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--sl-spacing-3x-small, 0.125rem) var(--sl-spacing-x-small, 0.5rem);
		color: var(--result-color);
		font-weight: var(--sl-font-weight-semibold, 600);

		.points {
			margin-inline-start: auto;
			color: var(--quiz-muted);
			font-weight: var(--sl-font-weight-normal, 400);
			font-variant-numeric: tabular-nums;
		}
	}

	.result-detail {
		margin: 0;
		color: var(--sl-color-neutral-700, CanvasText);
		font-size: var(--sl-font-size-small, 0.875rem);
	}

	.rubric-checklist {
		display: grid;
		gap: var(--sl-spacing-2x-small, 0.25rem);

		label {
			display: flex;
			gap: var(--sl-spacing-x-small, 0.5rem);
			align-items: baseline;
		}
	}

	.author {
		display: grid;
		gap: var(--sl-spacing-2x-small, 0.25rem);
		padding: var(--sl-spacing-x-small, 0.5rem) var(--sl-spacing-small, 0.75rem);
		border: 1px dashed var(--sl-color-primary-300, #7dd3fc);
		border-radius: var(--math-radius);
		background: var(--math-primary-soft);
		font-size: var(--sl-font-size-small, 0.875rem);

		> .author-title {
			color: var(--sl-color-primary-800, var(--math-primary));
			font-weight: var(--sl-font-weight-semibold, 600);
		}

		label {
			display: grid;
			gap: 2px;
		}

		.row {
			display: flex;
			flex-wrap: wrap;
			gap: var(--sl-spacing-x-small, 0.5rem);
			align-items: end;
		}

		.field {
			min-block-size: 2rem;
		}

		textarea.field {
			padding-block: var(--sl-spacing-2x-small, 0.25rem);
			resize: vertical;
		}

		.error {
			color: var(--math-danger);
		}
	}

	.visually-hidden {
		position: absolute;
		inline-size: 1px;
		block-size: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	math {
		font-size: 1.1em;
	}

	@media print {
		:host {
			break-inside: avoid;
		}

		.task-actions,
		.edit-buttons,
		.author {
			display: none;
		}
	}

	@media (forced-colors: active) {
		.field.correct,
		.field.wrong {
			border-width: 2px;
		}
	}
`;
