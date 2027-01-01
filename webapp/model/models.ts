import JSONModel from "sap/ui/model/json/JSONModel";
import BindingMode from "sap/ui/model/BindingMode";

import Device from "sap/ui/Device";

export function createEmptyQuizSessionData(): Record<string, unknown> {
	return {
		busy: false,
		mode: "learning",
		timeLimitMinutes: 0,
		progressPercent: 0,
		progressText: "",
		remainingTimeSeconds: 0,
		timerText: "",
		successFeedbackVisible: false,
		questions: [],
		answers: {},
		textAnswers: {},
		feedback: {},
		selectedPartIds: [],
		currentQuestionIndex: 0,
		currentQuestion: null,
		quiz: null
	};
}

export default {
	createDeviceModel: () => {
		const oModel = new JSONModel(Device);
		oModel.setDefaultBindingMode(BindingMode.OneWay);
		return oModel;
	}
};
