import BaseController from "./BaseController";
import JSONModel from "sap/ui/model/json/JSONModel";
import MessageBox from "sap/m/MessageBox";
import {createEmptyQuizSessionData} from "../model/models";

/**
 * @namespace io.github.eborzykh.quizstudio.controller
 */
export default class Results extends BaseController {
	public onInit(): void {
		this.getRouter().getRoute("results")?.attachPatternMatched(() => {
			void this.onRouteMatched();
		});
	}

	public onBackToDetails(): void {
		const resultsModel = this.getOwnerComponent().getModel("results") as JSONModel;
		const result = resultsModel.getData() as {quiz?: {TestId?: string}};
		const testId = result.quiz?.TestId;
		(this.getOwnerComponent().getModel("session") as JSONModel).setData(createEmptyQuizSessionData());
		if (testId) {
			this.navTo("details", {testId}, true);
		} else {
			resultsModel.setData({});
			this.navTo("main", {}, true);
		}
	}

	private async onRouteMatched(): Promise<void> {
		const result = (this.getOwnerComponent().getModel("results") as JSONModel).getData() as {
			questions?: unknown[];
		};
		if (result?.questions?.length) {
			return;
		}

		const bundle = await this.getResourceBundle();
		MessageBox.information(bundle.getText("resultsNotAvailable"));
		this.navTo("main", {}, true);
	}
}
