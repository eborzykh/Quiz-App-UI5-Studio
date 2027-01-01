import BaseController from "./BaseController";
import JSONModel from "sap/ui/model/json/JSONModel";
import MessageBox from "sap/m/MessageBox";
import Dialog from "sap/m/Dialog";
import {
	getErrorMessage,
	type AIQuizCreateParameters,
	type AIQuizModelOption,
	type TriviaCategoryOption,
	type TriviaDifficultyOption,
	type TriviaQuizParameters
} from "../service/QuizService";

export default abstract class QuizCreationController extends BaseController {
	protected initializeQuizCreationModels(): void {
		this.setModel(
			new JSONModel({
				busy: false,
				modelOptions: [],
				optionsWarning: ""
			}),
			"aiCreate"
		);
		this.setModel(
			new JSONModel({
				busy: false,
				categoryOptions: [],
				difficultyOptions: [],
				optionsWarning: ""
			}),
			"trivia"
		);
	}

	public async onOpenAICreateDialog(): Promise<void> {
		const aiModel = this.getModel("aiCreate") as JSONModel;
		if (this.getOwnerComponent().isDemoMode()) {
			aiModel.setData({
				p_Name: "",
				p_Topic: "",
				p_Count: 1,
				p_Key: "",
				p_Model: "",
				busy: false,
				modelOptions: [],
				optionsWarning: ""
			});
			(this.byId("aiCreateDialog") as Dialog).open();
			return;
		}
		aiModel.setProperty("/busy", true);
		try {
			const quizService = this.getOwnerComponent().getQuizService();
			const defaults = await quizService.getAIQuizCreateDefaults();
			let modelOptions: AIQuizModelOption[];
			let optionsWarning = "";
			try {
				modelOptions = await quizService.getAIQuizModelOptions();
			} catch (error) {
				modelOptions = defaults.p_Model
					? [{Model: defaults.p_Model, ModelText: defaults.p_Model}]
					: [];
				const bundle = await this.getResourceBundle();
				const details = getErrorMessage(error);
				optionsWarning = [bundle.getText("aiOptionsFallbackWarning"), details].filter(Boolean).join("\n\n");
			}

			aiModel.setData({
				...defaults,
				p_Key: defaults.p_Key ?? "",
				busy: false,
				modelOptions,
				optionsWarning
			});
			(this.byId("aiCreateDialog") as Dialog).open();
		} catch (error) {
			const bundle = await this.getResourceBundle();
			const details = getErrorMessage(error);
			MessageBox.error(
				details ? `${bundle.getText("aiActionError")}\n\n${details}` : bundle.getText("aiActionError")
			);
		} finally {
			aiModel.setProperty("/busy", false);
		}
	}

	public onCancelAICreate(): void {
		(this.byId("aiCreateDialog") as Dialog).close();
	}

	public onAICreateDialogAfterClose(): void {
		(this.getModel("aiCreate") as JSONModel).setProperty("/p_Key", "");
	}

	public async onOpenTriviaDialog(): Promise<void> {
		const triviaModel = this.getModel("trivia") as JSONModel;
		if (this.getOwnerComponent().isDemoMode()) {
			triviaModel.setData({
				p_Name: "",
				p_Count: 1,
				p_Category: "",
				p_Difficulty: "",
				busy: false,
				categoryOptions: [],
				difficultyOptions: [],
				optionsWarning: ""
			});
			(this.byId("triviaCreateDialog") as Dialog).open();
			return;
		}
		triviaModel.setProperty("/busy", true);
		try {
			const quizService = this.getOwnerComponent().getQuizService();
			const defaults = await quizService.getTriviaQuizDefaults();
			const [categoriesResult, difficultiesResult] = await Promise.allSettled([
				quizService.getTriviaCategoryOptions(),
				quizService.getTriviaDifficultyOptions()
			]);
			const categoryOptions: TriviaCategoryOption[] =
				categoriesResult.status === "fulfilled"
					? categoriesResult.value
					: defaults.p_Category
						? [{Category: defaults.p_Category, CategoryText: defaults.p_Category}]
						: [];
			const difficultyOptions: TriviaDifficultyOption[] =
				difficultiesResult.status === "fulfilled"
					? difficultiesResult.value
					: defaults.p_Difficulty
						? [{Difficulty: defaults.p_Difficulty, DifficultyText: defaults.p_Difficulty}]
						: [];
			const optionErrorDetails = [
				categoriesResult.status === "rejected" ? getErrorMessage(categoriesResult.reason) : "",
				difficultiesResult.status === "rejected" ? getErrorMessage(difficultiesResult.reason) : ""
			].filter(Boolean);
			let optionsWarning = "";
			if (optionErrorDetails.length > 0) {
				const bundle = await this.getResourceBundle();
				optionsWarning = [bundle.getText("triviaOptionsFallbackWarning"), ...optionErrorDetails].join(
					"\n\n"
				);
			}

			triviaModel.setData({
				...defaults,
				p_Category: defaults.p_Category ?? "",
				p_Difficulty: defaults.p_Difficulty ?? "",
				busy: false,
				categoryOptions,
				difficultyOptions,
				optionsWarning
			});
			(this.byId("triviaCreateDialog") as Dialog).open();
		} catch (error) {
			const bundle = await this.getResourceBundle();
			const details = getErrorMessage(error);
			MessageBox.error(
				details ? `${bundle.getText("triviaActionError")}\n\n${details}` : bundle.getText("triviaActionError")
			);
		} finally {
			triviaModel.setProperty("/busy", false);
		}
	}

	public onCancelTriviaCreate(): void {
		(this.byId("triviaCreateDialog") as Dialog).close();
	}

	public async onSubmitTriviaQuiz(): Promise<void> {
		if (this.getOwnerComponent().isDemoMode()) {
			return;
		}
		const model = this.getModel("trivia") as JSONModel;
		const name = String(model.getProperty("/p_Name") ?? "").trim();
		const count = Number(model.getProperty("/p_Count"));
		if (!name || !Number.isInteger(count) || count < 1 || count > 32767) {
			const bundle = await this.getResourceBundle();
			MessageBox.error(bundle.getText("triviaCreateInvalid"));
			return;
		}

		const parameters: TriviaQuizParameters = {
			p_Name: name,
			p_Count: count
		};
		const category = String(model.getProperty("/p_Category") ?? "");
		const difficulty = String(model.getProperty("/p_Difficulty") ?? "");
		if (category) {
			parameters.p_Category = category;
		}
		if (difficulty) {
			parameters.p_Difficulty = difficulty;
		}

		model.setProperty("/busy", true);
		try {
			const quiz = await this.getOwnerComponent().getQuizService().createTriviaQuiz(parameters);
			if (!quiz) {
				const bundle = await this.getResourceBundle();
				MessageBox.warning(bundle.getText("quizCreateResultUnknown"));
				return;
			}
			(this.byId("triviaCreateDialog") as Dialog).close();
			this.navTo("details", {testId: quiz.TestId});
		} catch (error) {
			const bundle = await this.getResourceBundle();
			const details = getErrorMessage(error);
			MessageBox.error(
				[bundle.getText("triviaCreateError"), details, bundle.getText("quizCreateResultUnknown")]
					.filter(Boolean).join("\n\n")
			);
		} finally {
			model.setProperty("/busy", false);
		}
	}

	public async onSubmitAIQuizCreate(): Promise<void> {
		if (this.getOwnerComponent().isDemoMode()) {
			return;
		}
		const model = this.getModel("aiCreate") as JSONModel;
		const name = String(model.getProperty("/p_Name") ?? "").trim();
		const topic = String(model.getProperty("/p_Topic") ?? "").trim();
		const count = Number(model.getProperty("/p_Count"));
		const apiKey = String(model.getProperty("/p_Key") ?? "");
		const modelName = String(model.getProperty("/p_Model") ?? "");
		if (!name || !topic || !apiKey.trim() || !modelName || !Number.isInteger(count) || count < 1 || count > 32767) {
			const bundle = await this.getResourceBundle();
			MessageBox.error(bundle.getText("aiCreateInvalid"));
			return;
		}

		const parameters: AIQuizCreateParameters = {
			p_Name: name,
			p_Topic: topic,
			p_Count: count,
			p_Key: apiKey,
			p_Model: modelName
		};
		model.setProperty("/busy", true);
		try {
			const quiz = await this.getOwnerComponent().getQuizService().createAIQuiz(parameters);
			if (!quiz) {
				const bundle = await this.getResourceBundle();
				MessageBox.warning(bundle.getText("quizCreateResultUnknown"));
				return;
			}
			(this.byId("aiCreateDialog") as Dialog).close();
			this.navTo("details", {testId: quiz.TestId});
		} catch (error) {
			const bundle = await this.getResourceBundle();
			const details = getErrorMessage(error);
			MessageBox.error(
				[bundle.getText("aiCreateError"), details, bundle.getText("quizCreateResultUnknown")]
					.filter(Boolean).join("\n\n")
			);
		} finally {
			model.setProperty("/busy", false);
		}
	}
}
