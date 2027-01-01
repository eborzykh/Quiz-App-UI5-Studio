import BaseController from "./BaseController";
import JSONModel from "sap/ui/model/json/JSONModel";
import HTML from "sap/ui/core/HTML";
import Dialog from "sap/m/Dialog";
import MessageBox from "sap/m/MessageBox";
import type {CheckBox$SelectEvent} from "sap/m/CheckBox";
import type {Route$PatternMatchedEvent} from "sap/ui/core/routing/Route";
import {
	getErrorMessage,
	hasPartAssignment,
	type AIQuizCloneParameters,
	type Quiz,
	type QuizPart
} from "../service/QuizService";
import {getQuizIdentity, type QuizProgress} from "../service/UsageService";
import {buildDetailsParts} from "../model/detailsPresentation";

interface DetailsPart extends QuizPart {
	selected: boolean;
	questionCount: number;
}

/**
 * @namespace io.github.eborzykh.quizstudio.controller
 */
export default class Details extends BaseController {
	public onInit(): void {
		this.setModel(
			new JSONModel({
				quiz: null,
				isOwner: false,
				busy: false,
				hasParts: false,
				hasQuestions: false,
				aiCloneLoading: false,
				parts: [],
				selectedPartIds: [],
				availableQuestionCount: 0,
				canStart: false,
				progress: null,
				examQuestionCount: 1,
				examTimeLimitMinutes: 30
			}),
			"details"
		);
		this.setModel(
			new JSONModel({
				busy: false,
				optionsWarning: "",
				modelOptions: [],
				difficultyOptions: [],
				progressOptions: []
			}),
			"aiClone"
		);
		this.getRouter().getRoute("details")?.attachPatternMatched((event) => {
			void this.onRouteMatched(event);
		});
	}

	public async onOpenAICloneDialog(): Promise<void> {
		const quiz = this.getQuiz();
		const detailsModel = this.getModel("details") as JSONModel;
		if (!quiz || !(detailsModel.getProperty("/hasQuestions") as boolean)) {
			return;
		}

		const aiModel = this.getModel("aiClone") as JSONModel;
		if (this.getOwnerComponent().isDemoMode()) {
			aiModel.setData({
				p_Name: "",
				p_Count: 1,
				p_Difficulty: "",
				p_Progress: "",
				p_Key: "",
				p_Model: "",
				busy: false,
				modelOptions: [],
				difficultyOptions: [],
				progressOptions: [],
				optionsWarning: ""
			});
			(this.byId("aiCloneDialog") as Dialog).open();
			return;
		}

		detailsModel.setProperty("/aiCloneLoading", true);
		aiModel.setProperty("/busy", true);
		try {
			const quizService = this.getOwnerComponent().getQuizService();
			const defaults = await quizService.getAIQuizCloneDefaults(quiz.TestId);
			const [modelsResult, difficultiesResult, progressResult] = await Promise.allSettled([
				quizService.getAIQuizModelOptions(),
				quizService.getAIQuizDifficultyOptions(),
				quizService.getAIQuizProgressOptions()
			]);
			const bundle = await this.getResourceBundle();
			const optionErrors = [modelsResult, difficultiesResult, progressResult]
				.filter((result) => result.status === "rejected")
				.map((result) => (result.status === "rejected" ? getErrorMessage(result.reason) : ""))
				.filter(Boolean);
			const modelOptions =
				modelsResult.status === "fulfilled"
					? modelsResult.value
					: defaults.p_Model
						? [{Model: defaults.p_Model, ModelText: defaults.p_Model}]
						: [];
			const difficultyOptions =
				difficultiesResult.status === "fulfilled"
					? difficultiesResult.value
					: [
							{
								Difficulty: defaults.p_Difficulty,
								DifficultyText: defaults.p_Difficulty || bundle.getText("aiUseServiceDefault")
							}
						];
			const progressOptions =
				progressResult.status === "fulfilled"
					? progressResult.value
					: [
							{
								Progress: defaults.p_Progress,
								ProgressText: defaults.p_Progress || bundle.getText("aiUseServiceDefault")
							}
						];

			aiModel.setData({
				...defaults,
				p_Key: defaults.p_Key ?? "",
				busy: false,
				modelOptions,
				difficultyOptions,
				progressOptions,
				optionsWarning: optionErrors.length
					? [bundle.getText("aiOptionsFallbackWarning"), ...optionErrors].filter(Boolean).join("\n\n")
					: ""
			});
			(this.byId("aiCloneDialog") as Dialog).open();
		} catch (error) {
			const bundle = await this.getResourceBundle();
			const details = getErrorMessage(error);
			MessageBox.error(
				details ? `${bundle.getText("aiActionError")}\n\n${details}` : bundle.getText("aiActionError")
			);
		} finally {
			aiModel.setProperty("/busy", false);
			detailsModel.setProperty("/aiCloneLoading", false);
		}
	}

	public onCancelAIClone(): void {
		(this.byId("aiCloneDialog") as Dialog).close();
	}

	public onAICloneDialogAfterClose(): void {
		(this.getModel("aiClone") as JSONModel).setProperty("/p_Key", "");
	}

	public async onSubmitAIQuizClone(): Promise<void> {
		if (this.getOwnerComponent().isDemoMode()) {
			return;
		}
		const quiz = this.getQuiz();
		const aiModel = this.getModel("aiClone") as JSONModel;
		const count = Number(aiModel.getProperty("/p_Count"));
		if (
			!quiz ||
			!(this.getModel("details") as JSONModel).getProperty("/hasQuestions") ||
			!Number.isInteger(count) ||
			count < 1 ||
			count > 32767
		) {
			const bundle = await this.getResourceBundle();
			MessageBox.error(bundle.getText("aiCloneInvalid"));
			return;
		}

		const parameters: AIQuizCloneParameters = {
			p_Name: String(aiModel.getProperty("/p_Name") ?? ""),
			p_Count: count,
			p_Difficulty: String(aiModel.getProperty("/p_Difficulty") ?? ""),
			p_Progress: String(aiModel.getProperty("/p_Progress") ?? ""),
			p_Key: String(aiModel.getProperty("/p_Key") ?? ""),
			p_Model: String(aiModel.getProperty("/p_Model") ?? "")
		};
		aiModel.setProperty("/busy", true);
		try {
			const clonedQuiz = await this.getOwnerComponent()
				.getQuizService()
				.cloneAIQuiz(quiz.TestId, parameters);
			if (!clonedQuiz) {
				const bundle = await this.getResourceBundle();
				MessageBox.warning(bundle.getText("aiCloneResultUnknown"));
				return;
			}
			(this.byId("aiCloneDialog") as Dialog).close();
			this.navTo("details", {testId: clonedQuiz.TestId}, true);
		} catch (error) {
			const bundle = await this.getResourceBundle();
			const details = getErrorMessage(error);
			MessageBox.error(
				[bundle.getText("aiCloneError"), details, bundle.getText("aiCloneResultUnknown")]
					.filter(Boolean).join("\n\n")
			);
		} finally {
			aiModel.setProperty("/busy", false);
		}
	}

	public onPublishQuiz(): Promise<void> {
		return this.updatePublicationStatus(true);
	}

	public onUnpublishQuiz(): Promise<void> {
		return this.updatePublicationStatus(false);
	}

	public onStartLearningMode(): void {
		const quiz = this.getQuiz();
		const model = this.getModel("details") as JSONModel;
		const selectedPartIds = model.getProperty("/selectedPartIds") as string[];
		if (!quiz || !(model.getProperty("/canStart") as boolean)) {
			return;
		}

		this.navTo("play", {
			testId: quiz.TestId,
			mode: "learning",
			questionCount: String(model.getProperty("/availableQuestionCount")),
			timeLimitMinutes: "0",
			partIds: selectedPartIds.join(",") || "-"
		});
	}

	public onPartSelected(event: CheckBox$SelectEvent): void {
		const model = this.getModel("details") as JSONModel;
		const part = event.getSource().getBindingContext("details")?.getObject() as DetailsPart | undefined;
		if (!part) {
			return;
		}

		const parts = model.getProperty("/parts") as DetailsPart[];
		const updatedParts = parts.map((item) =>
			item.PartId === part.PartId ? {...item, selected: event.getParameter("selected")} : item
		);
		model.setProperty("/parts", updatedParts);
		this.updateSelectedParts(updatedParts);
	}

	public onOpenExamSettings(): void {
		(this.byId("examSettingsDialog") as Dialog).open();
	}

	public onCancelExam(): void {
		(this.byId("examSettingsDialog") as Dialog).close();
	}

	public async onStartExam(): Promise<void> {
		const quiz = this.getQuiz();
		const model = this.getModel("details") as JSONModel;
		const questionCount = Number(model.getProperty("/examQuestionCount"));
		const timeLimitMinutes = Number(model.getProperty("/examTimeLimitMinutes"));
		const availableQuestionCount = Number(model.getProperty("/availableQuestionCount"));
		const selectedPartIds = model.getProperty("/selectedPartIds") as string[];
		const hasParts = model.getProperty("/hasParts") as boolean;
		if (
			!quiz ||
			!(model.getProperty("/canStart") as boolean) ||
			(hasParts && selectedPartIds.length === 0) ||
			!Number.isInteger(questionCount) ||
			questionCount < 1 ||
			questionCount > availableQuestionCount ||
			!Number.isInteger(timeLimitMinutes) ||
			timeLimitMinutes < 1
		) {
			const bundle = await this.getResourceBundle();
			MessageBox.error(bundle.getText("examSettingsInvalid"));
			return;
		}

		(this.byId("examSettingsDialog") as Dialog).close();
		this.getOwnerComponent().prepareExam(quiz.TestId);
		this.navTo("play", {
			testId: quiz.TestId,
			mode: "exam",
			questionCount: String(questionCount),
			timeLimitMinutes: String(timeLimitMinutes),
			partIds: selectedPartIds.join(",") || "-"
		});
	}

	private async onRouteMatched(event: Route$PatternMatchedEvent): Promise<void> {
		const testId = (event.getParameter("arguments") as {testId: string}).testId;
		await this.loadQuizDetails(testId);
	}

	private async updatePublicationStatus(publish: boolean): Promise<void> {
		const quiz = this.getQuiz();
		const model = this.getModel("details") as JSONModel;
		if (!quiz || (model.getProperty("/busy") as boolean)) {
			return;
		}

		model.setProperty("/busy", true);
		try {
			const quizService = this.getOwnerComponent().getQuizService();
			if (quiz.UploadBy !== await quizService.getCurrentUser()) {
				return;
			}
			if (publish) {
				await quizService.publishQuiz(quiz.TestId);
			} else {
				await quizService.unpublishQuiz(quiz.TestId);
			}
			await this.loadQuizDetails(quiz.TestId);
		} catch (error) {
			const bundle = await this.getResourceBundle();
			const details = getErrorMessage(error);
			MessageBox.error(
				details ? `${bundle.getText("serviceError")}\n\n${details}` : bundle.getText("serviceError")
			);
		} finally {
			model.setProperty("/busy", false);
		}
	}

	private async loadQuizDetails(testId: string): Promise<void> {
		const model = this.getModel("details") as JSONModel;
		model.setProperty("/busy", true);
		model.setProperty("/quiz", null);
		model.setProperty("/isOwner", false);

		try {
			const quizService = this.getOwnerComponent().getQuizService();
			const quiz = await quizService.getQuiz(testId);
			if (!quiz) {
				const bundle = await this.getResourceBundle();
				MessageBox.error(bundle.getText("quizNotFound"));
				this.navTo("main", {}, true);
				return;
			}
			const [parts, questions, progressByQuiz] = await Promise.all([
				quizService.getParts(testId),
				quizService.getQuestions(testId),
				this.getOwnerComponent().getUsageService().getProgressForQuizzes([quiz])
			]);
			const hasParts =
				(quiz.Part_Count ?? 0) > 0 ||
				parts.length > 0 ||
				questions.some((question) => hasPartAssignment(question.PartId));
			if (hasParts && parts.length === 0) {
				throw new Error("The quiz has parts, but the service returned no Part entities.");
			}
			const progress = progressByQuiz[getQuizIdentity(quiz)];
			const chart = this.byId("progressDonut") as HTML | undefined;
			if (!chart) {
				throw new Error("The progress chart control is not available.");
			}
			const detailsParts = buildDetailsParts(parts, questions);
			const totalQuestions = questions.length;
			model.setProperty("/quiz", quiz);
			model.setProperty("/isOwner", quiz.UploadBy === await quizService.getCurrentUser());
			model.setProperty("/hasParts", hasParts);
			model.setProperty("/hasQuestions", totalQuestions > 0);
			model.setProperty("/parts", detailsParts);
			if (hasParts) {
				this.updateSelectedParts(detailsParts);
			} else {
				model.setProperty("/selectedPartIds", []);
				model.setProperty("/availableQuestionCount", totalQuestions);
				model.setProperty("/canStart", totalQuestions > 0);
			}
			model.setProperty("/examQuestionCount", Math.max(1, Number(model.getProperty("/availableQuestionCount"))));
			model.setProperty("/examTimeLimitMinutes", 30);
			model.setProperty("/progress", progress);
			chart.setDOMContent(this.createProgressDonut(progress, chart.getId()));
		} catch (error) {
			const bundle = await this.getResourceBundle();
			const details = getErrorMessage(error);
			MessageBox.error(
				details ? `${bundle.getText("serviceError")}\n\n${details}` : bundle.getText("serviceError")
			);
			this.navTo("main", {}, true);
		} finally {
			model.setProperty("/busy", false);
		}
	}

	private createProgressDonut(progress: QuizProgress, chartId: string): SVGSVGElement {
		const radius = 36;
		const circumference = 2 * Math.PI * radius;
		const segments = [
			{value: progress.correct, color: "var(--sapPositiveColor)", opacity: 1},
			{value: progress.improved, color: "var(--sapPositiveColor)", opacity: 0.7},
			{value: progress.incorrect, color: "var(--sapNegativeColor)", opacity: 1},
			{value: progress.unanswered, color: "var(--sapNeutralColor)", opacity: 1}
		];
		const svgNamespace = "http://www.w3.org/2000/svg";
		const svg = document.createElementNS(svgNamespace, "svg");
		svg.id = chartId;
		svg.setAttribute("width", "192");
		svg.setAttribute("height", "192");
		svg.setAttribute("viewBox", "0 0 100 100");
		svg.setAttribute("aria-hidden", "true");
		svg.style.display = "block";
		svg.style.maxWidth = "100%";
		svg.style.margin = "auto";

		const track = document.createElementNS(svgNamespace, "circle");
		track.setAttribute("cx", "50");
		track.setAttribute("cy", "50");
		track.setAttribute("r", String(radius));
		track.setAttribute("fill", "none");
		track.setAttribute("stroke", "var(--sapNeutralColor)");
		track.setAttribute("stroke-width", "14");
		track.setAttribute("opacity", progress.total === 0 ? "0.35" : "0.15");
		svg.appendChild(track);

		const segmentGroup = document.createElementNS(svgNamespace, "g");
		segmentGroup.setAttribute("transform", "rotate(-90 50 50)");
		let offset = 0;
		for (const segment of segments) {
			if (segment.value <= 0 || progress.total === 0) {
				continue;
			}
			const length = (segment.value / progress.total) * circumference;
			const circle = document.createElementNS(svgNamespace, "circle");
			circle.setAttribute("cx", "50");
			circle.setAttribute("cy", "50");
			circle.setAttribute("r", String(radius));
			circle.setAttribute("fill", "none");
			circle.setAttribute("stroke", segment.color);
			circle.setAttribute("stroke-width", "14");
			circle.setAttribute("stroke-opacity", String(segment.opacity));
			circle.setAttribute("stroke-dasharray", `${length.toFixed(3)} ${(circumference - length).toFixed(3)}`);
			circle.setAttribute("stroke-dashoffset", (-offset).toFixed(3));
			segmentGroup.appendChild(circle);
			offset += length;
		}
		svg.appendChild(segmentGroup);
		return svg;
	}

	private updateSelectedParts(parts: DetailsPart[]): void {
		const model = this.getModel("details") as JSONModel;
		const selectedParts = parts.filter((part) => part.selected);
		const selectedPartIds = selectedParts.map((part) => part.PartId);
		const availableQuestionCount = selectedParts.reduce((count, part) => count + part.questionCount, 0);
		const hasParts = model.getProperty("/hasParts") as boolean;
		model.setProperty("/selectedPartIds", selectedPartIds);
		model.setProperty("/availableQuestionCount", availableQuestionCount);
		model.setProperty("/canStart", selectedPartIds.length > 0 && availableQuestionCount > 0);

		const questionCount = Number(model.getProperty("/examQuestionCount"));
		if (questionCount > availableQuestionCount) {
			model.setProperty("/examQuestionCount", Math.max(1, availableQuestionCount));
		}
		if (!hasParts) {
			model.setProperty("/canStart", availableQuestionCount > 0);
		}
	}

	private getQuiz(): Quiz | null {
		return (this.getModel("details") as JSONModel).getProperty("/quiz") as Quiz | null;
	}
}
