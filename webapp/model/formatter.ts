export default {
	formatValue: (value: string) => {
		return value?.toUpperCase();
	},
	formatRadialProgress: (value: unknown) => {
		const numericValue = Number(value);
		const percent = Number.isFinite(numericValue)
			? Math.min(100, Math.max(0, numericValue))
			: 0;
		return `<div class="quizSpecCardRadialProgressTrack" style="--quiz-progress:${percent}%;" aria-hidden="true"><span class="quizSpecCardRadialProgressValue">${percent}%</span></div>`;
	}
};
