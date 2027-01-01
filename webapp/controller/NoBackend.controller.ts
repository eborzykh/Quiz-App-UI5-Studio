import BaseController from "./BaseController";
import {getErrorMessage} from "../service/QuizService";

/**
 * @namespace io.github.eborzykh.quizstudio.controller
 */
export default class NoBackend extends BaseController {
	public async onRetry(): Promise<void> {
		const component = this.getOwnerComponent();
		if (component.isDemoMode()) {
			try {
				await component.reloadDemoData();
				component.clearStartupError();
			} catch (error) {
				component.setStartupError(getErrorMessage(error));
				return;
			}
		} else {
			component.clearStartupError();
		}
		this.navTo("welcome", {}, true);
	}
}
