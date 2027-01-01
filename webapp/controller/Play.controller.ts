import BaseController from "./BaseController";
import JSONModel from "sap/ui/model/json/JSONModel";
import MessageBox from "sap/m/MessageBox";
import MessageToast from "sap/m/MessageToast";
import Dialog from "sap/m/Dialog";
import type {CheckBox$SelectEvent} from "sap/m/CheckBox";
import type {RadioButtonGroup$SelectEvent} from "sap/m/RadioButtonGroup";
import type {Input$LiveChangeEvent} from "sap/m/Input";
import type {Route$PatternMatchedEvent} from "sap/ui/core/routing/Route";
import {createEmptyQuizSessionData} from "../model/models";
import QuizService, {
	getErrorMessage,
	hasPartAssignment,
	type QuizMode,
	type QuizSession,
	type QuizSessionModel,
	type QuizVariantView
} from "../service/QuizService";
import {getQuizIdentity} from "../service/UsageService";

interface LearningProgressUpdateFailure {
	questionId: string;
	error: unknown;
}

/**
 * @namespace io.github.eborzykh.quizstudio.controller
 */
export default class Play extends BaseController {
	private countdownTimer: number | undefined;
	private feedbackTimer: number | undefined;
	private examDeadline = 0;
	private routeGeneration = 0;
	private playHash = "";
	private activeExamTestId: string | undefined;
	private submittingExam = false;

	public onInit(): void {
		window.addEventListener("hashchange", this.onHashChange);
		this.getRouter().getRoute("play")?.attachPatternMatched(this.onPlayRouteMatched);
	}

	public onExit(): void {
		window.removeEventListener("hashchange", this.onHashChange);
		this.getRouter().getRoute("play")?.detachPatternMatched(this.onPlayRouteMatched);
		this.routeGeneration += 1;
		this.clearTimers();
	}

	private readonly onPlayRouteMatched = (event: Route$PatternMatchedEvent): void => {
		void this.onRouteMatched(event);
	};

	public onAnswerSelected(event: CheckBox$SelectEvent): void {
		const session = this.getSessionModel().getData() as QuizSessionModel;
		const question = session.currentQuestion;
		const variant = event.getSource().getBindingContext("session")?.getObject() as QuizVariantView | undefined;

		if (!question || !variant) {
			return;
		}

		const updatedSession = this.getOwnerComponent()
			.getQuizService()
			.setAnswer(session, question.QuestionId, variant.VariantId, event.getParameter("selected"));
		this.clearFeedbackTimer();
		this.getSessionModel().setProperty("/successFeedbackVisible", false);
		this.syncSession(updatedSession);
	}

	public onSingleAnswerSelected(event: RadioButtonGroup$SelectEvent): void {
		const session = this.getSessionModel().getData() as QuizSessionModel;
		const question = session.currentQuestion;
		const selectedIndex = event.getParameter("selectedIndex");
		const variant = question?.variants[selectedIndex];

		if (!question || !variant) {
			return;
		}

		const updatedSession = this.getOwnerComponent()
			.getQuizService()
			.setAnswer(session, question.QuestionId, variant.VariantId, true);
		this.clearFeedbackTimer();
		this.getSessionModel().setProperty("/successFeedbackVisible", false);
		this.syncSession(updatedSession);
	}

	public onTextAnswerChanged(event: Input$LiveChangeEvent): void {
		const session = this.getSessionModel().getData() as QuizSessionModel;
		const question = session.currentQuestion;

		if (!question) {
			return;
		}

		const updatedSession = this.getOwnerComponent()
			.getQuizService()
			.setTextAnswer(session, question.QuestionId, event.getParameter("value"));
		this.clearFeedbackTimer();
		this.getSessionModel().setProperty("/successFeedbackVisible", false);
		this.syncSession(updatedSession);
	}

	public onPreviousQuestion(): void {
		const session = this.getSessionModel().getData() as QuizSessionModel;
		void this.showQuestion(session.currentQuestionIndex - 1);
	}

	public onNextQuestion(): void {
		const session = this.getSessionModel().getData() as QuizSessionModel;
		if (
			session.mode === "learning" &&
			(session.currentQuestion?.feedback === "incorrect" ||
				session.currentQuestionIndex >= session.questions.length - 1)
		) {
			this.continueLearning();
			return;
		}

		void this.showQuestion(session.currentQuestionIndex + 1);
	}

	public onContinueAfterIncorrectAnswer(): void {
		this.onNextQuestion();
	}

	public onSkipQuestion(): void {
		const session = this.getSessionModel().getData() as QuizSessionModel;
		const question = session.currentQuestion;
		if (session.mode !== "learning" || !question) {
			return;
		}

		const updatedSession = this.getOwnerComponent()
			.getQuizService()
			.skipQuestion(session, question.QuestionId);
		this.syncSession(updatedSession);
		this.continueLearning();
	}

	public async onEvaluateAnswer(): Promise<void> {
		const session = this.getSessionModel().getData() as QuizSessionModel;
		const question = session.currentQuestion;
		if (
			session.mode !== "learning" ||
			!question?.hasAnswer ||
			session.feedback[question.QuestionId] ||
			session.busy
		) {
			return;
		}

		this.clearFeedbackTimer();
		const model = this.getSessionModel();
		model.setProperty("/successFeedbackVisible", false);
		const quizService = this.getOwnerComponent().getQuizService();
		const updatedSession = quizService.evaluateAnswer(session, question.QuestionId);
		const evaluatedQuestion = quizService.getQuestionView(updatedSession, session.currentQuestionIndex);
		if (!evaluatedQuestion) {
			return;
		}
		this.syncSession(updatedSession);
		model.setProperty("/busy", true);

		if (evaluatedQuestion.feedback === "correct") {
			model.setProperty("/successFeedbackVisible", true);
			this.feedbackTimer = window.setTimeout(() => {
				this.feedbackTimer = undefined;
				const currentSession = model.getData() as QuizSessionModel;
				if (currentSession.currentQuestion?.QuestionId !== question.QuestionId) {
					return;
				}

				model.setProperty("/successFeedbackVisible", false);
				this.continueLearning();
			}, 2000);
		}

		let updateFailed = false;
		let updateError: unknown;
		try {
			if (evaluatedQuestion.feedback === "correct") {
				await quizService.setQuestionCorrect(question.TestId, question.QuestionId);
			} else {
				await quizService.setQuestionIncorrect(question.TestId, question.QuestionId);
			}
		} catch (error) {
			updateFailed = true;
			updateError = error;
		} finally {
			model.setProperty("/busy", false);
		}

		if (updateFailed) {
			await this.showLearningProgressUpdateErrors([{questionId: question.QuestionId, error: updateError}]);
		}
	}

	public onSubmitQuiz(): void {
		const session = this.getSessionModel().getData() as QuizSessionModel;
		if (session.mode !== "exam" || this.submitIfExpired()) {
			return;
		}

		(this.byId("examSubmitDialog") as Dialog).open();
	}

	public async onConfirmSubmitQuiz(): Promise<void> {
		const session = this.getSessionModel().getData() as QuizSessionModel;
		if (session.mode !== "exam" || this.submitIfExpired()) {
			return;
		}
		(this.byId("examSubmitDialog") as Dialog).close();
		await this.submitExam(session, false);
	}

	public onCancelSubmitQuiz(): void {
		(this.byId("examSubmitDialog") as Dialog).close();
	}

	public onStopQuiz(): void {
		const session = this.getSessionModel().getData() as QuizSessionModel;
		if (this.submittingExam) {
			return;
		}
		if (session.mode !== "exam") {
			const testId = session.quiz?.TestId;
			this.discardSession();
			this.navTo(testId ? "details" : "main", testId ? {testId} : {}, true);
			return;
		}
		if (!this.activeExamTestId) {
			return;
		}

		if (this.submitIfExpired()) {
			return;
		}
		(this.byId("examAbandonDialog") as Dialog).open();
	}

	public onCancelAbandonExam(): void {
		if (!this.submitIfExpired()) {
			(this.byId("examAbandonDialog") as Dialog).close();
		}
	}

	public onConfirmAbandonExam(): void {
		const testId = this.activeExamTestId;
		if (!testId || this.submittingExam || this.submitIfExpired()) {
			return;
		}
		this.discardSession();
		this.navTo("details", {testId}, true);
	}

	private async onRouteMatched(event: Route$PatternMatchedEvent): Promise<void> {
		const args = event.getParameter("arguments") as {
			testId: string;
			mode: string;
			questionCount: string;
			timeLimitMinutes: string;
			partIds: string;
		};
		const testId = args.testId;
		const component = this.getOwnerComponent();
		const router = this.getRouter();
		if (router.getHashChanger().getHash() !== router.getURL("play", args)) {
			if (args.mode === "exam") {
				component.consumePreparedExam(testId);
			}
			return;
		}
		if (this.playHash && this.playHash !== window.location.hash) {
			this.discardSession();
		}
		const generation = ++this.routeGeneration;
		this.playHash = window.location.hash;
		if (args.mode === "exam" && !component.consumePreparedExam(testId)) {
			this.playHash = "";
			this.navTo("details", {testId}, true);
			return;
		}
		this.activeExamTestId = args.mode === "exam" ? testId : undefined;
		const model = this.getSessionModel();
		this.clearTimers();
		model.setData({...createEmptyQuizSessionData(), busy: true});
		this.getView().setBusy(true);

		try {
			if (args.mode !== "learning" && args.mode !== "exam") {
				const bundle = await this.getResourceBundle();
				if (!this.isCurrentRoute(generation)) {
					return;
				}
				MessageBox.error(bundle.getText("invalidQuizMode"));
				this.navTo("details", {testId}, true);
				return;
			}

			const mode: QuizMode = args.mode;
			const service = this.getOwnerComponent().getQuizService();
			const quiz = await service.getQuiz(testId);
			if (!this.isCurrentRoute(generation)) {
				return;
			}
			if (!quiz) {
				const bundle = await this.getResourceBundle();
				if (!this.isCurrentRoute(generation)) {
					return;
				}
				MessageBox.error(bundle.getText("quizNotFound"));
				this.navTo("main", {}, true);
				return;
			}

			const [parts, allQuestions] = await Promise.all([
				service.getParts(testId),
				service.getQuestions(testId)
			]);
			if (!this.isCurrentRoute(generation)) {
				return;
			}
			const hasParts =
				(quiz.Part_Count ?? 0) > 0 ||
				parts.length > 0 ||
				allQuestions.some((question) => hasPartAssignment(question.PartId));
			const selectedPartIds = args.partIds === "-" ? [] : args.partIds.split(",").filter(Boolean);
			if (
				(hasParts &&
					(parts.length === 0 ||
						selectedPartIds.length === 0 ||
						selectedPartIds.some((partId) => !parts.some((part) => part.PartId === partId)))) ||
				(!hasParts && selectedPartIds.length > 0)
			) {
				throw new Error("The selected quiz parts are missing or invalid.");
			}
			const questions = hasParts
				? allQuestions.filter((question) => {
						const partId = question.PartId;
						return hasPartAssignment(partId) && selectedPartIds.includes(partId);
					})
				: allQuestions;
			if (questions.length === 0) {
				const bundle = await this.getResourceBundle();
				if (!this.isCurrentRoute(generation)) {
					return;
				}
				MessageBox.information(
					hasParts
						? bundle.getText("selectedPartsHaveNoQuestions")
						: bundle.getText("quizHasNoQuestions")
				);
				this.navTo("details", {testId}, true);
				return;
			}

			const questionProgress =
				mode === "learning"
					? (await this.getOwnerComponent()
							.getUsageService()
							.getProgressForQuizzes([quiz]))[getQuizIdentity(quiz)].questionProgress
					: {};
			if (!this.isCurrentRoute(generation)) {
				return;
			}
			const session = QuizService.createSession(quiz, questions, {
				mode,
				questionCount: mode === "exam" ? Number(args.questionCount) : undefined,
				timeLimitMinutes: mode === "exam" ? Number(args.timeLimitMinutes) : undefined,
				selectedPartIds,
				questionProgress
			});
			model.setData({
				...session,
				busy: true,
				currentQuestionIndex: 0,
				currentQuestion: service.getQuestionView(session, 0),
				progressPercent: 0,
				progressText: "",
				remainingTimeSeconds: session.timeLimitMinutes * 60,
				timerText: mode === "exam" ? this.formatTime(session.timeLimitMinutes * 60) : "",
				successFeedbackVisible: false
			} satisfies QuizSessionModel);
			await this.updateProgress();
			if (mode === "exam" && this.isCurrentRoute(generation)) {
				this.startCountdown();
			}
		} catch (error) {
			if (!this.isCurrentRoute(generation)) {
				return;
			}
			const bundle = await this.getResourceBundle();
			if (!this.isCurrentRoute(generation)) {
				return;
			}
			const details = getErrorMessage(error);
			MessageBox.error(
				details ? `${bundle.getText("serviceError")}\n\n${details}` : bundle.getText("serviceError")
			);
			this.navTo("details", {testId}, true);
		} finally {
			if (this.isCurrentRoute(generation)) {
				model.setProperty("/busy", false);
				this.getView().setBusy(false);
			}
		}
	}

	private readonly onHashChange = (): void => {
		if (!this.playHash || this.playHash === window.location.hash || this.submittingExam) {
			return;
		}
		const testId = this.activeExamTestId;
		this.discardSession();
		if (testId) {
			this.navTo("details", {testId}, true);
		}
	};

	private isCurrentRoute(generation: number): boolean {
		return generation === this.routeGeneration && this.playHash === window.location.hash;
	}

	private discardSession(): void {
		this.routeGeneration += 1;
		this.playHash = "";
		this.activeExamTestId = undefined;
		this.clearTimers();
		(this.byId("examAbandonDialog") as Dialog).close();
		(this.byId("examSubmitDialog") as Dialog).close();
		this.getSessionModel().setData(createEmptyQuizSessionData());
		(this.getOwnerComponent().getModel("results") as JSONModel).setData({});
		this.getView().setBusy(false);
	}

	private async showQuestion(index: number): Promise<void> {
		const model = this.getSessionModel();
		const session = model.getData() as QuizSessionModel;
		const question = this.getOwnerComponent().getQuizService().getQuestionView(session, index);
		if (!question) {
			return;
		}

		this.clearFeedbackTimer();
		model.setProperty("/successFeedbackVisible", false);
		model.setProperty("/currentQuestionIndex", index);
		model.setProperty("/currentQuestion", question);
		await this.updateProgress();
	}

	private syncSession(session: QuizSession): void {
		const model = this.getSessionModel();
		const sessionModel = model.getData() as QuizSessionModel;
		model.setProperty("/answers", session.answers);
		model.setProperty("/textAnswers", session.textAnswers);
		model.setProperty("/feedback", session.feedback);
		model.setProperty(
			"/currentQuestion",
			this.getOwnerComponent()
				.getQuizService()
				.getQuestionView(session, sessionModel.currentQuestionIndex)
		);
		void this.updateProgress();
	}

	private continueLearning(): void {
		const session = this.getSessionModel().getData() as QuizSessionModel;
		const firstUnevaluated = session.questions.findIndex((question) => !session.feedback[question.QuestionId]);
		if (firstUnevaluated === -1) {
			void this.finishLearning(session);
			return;
		}

		const nextIndex = session.currentQuestionIndex + 1;
		void this.showQuestion(nextIndex < session.questions.length ? nextIndex : firstUnevaluated);
	}

	private async finishLearning(session: QuizSession): Promise<void> {
		this.clearTimers();
		const bundle = await this.getResourceBundle();
		if (this.getSessionModel().getData() !== session) {
			return;
		}
		MessageToast.show(bundle.getText("learningSessionCompleted"));
		this.navTo("details", {testId: session.quiz.TestId}, true);
	}

	private finishQuiz(session: QuizSession): void {
		this.clearTimers();
		this.getSessionModel().setProperty("/successFeedbackVisible", false);
		const result = this.getOwnerComponent().getQuizService().evaluate(session);
		(this.getOwnerComponent().getModel("results") as JSONModel).setData(result);
		const router = this.getRouter();
		if (router.getHashChanger().getHash() === router.getURL("results")) {
			router.parse(router.getURL("results"));
		} else {
			this.navTo("results", {}, true);
		}
	}

	private startCountdown(remainingMilliseconds?: number): void {
		this.clearCountdown();
		const model = this.getSessionModel();
		const session = model.getData() as QuizSessionModel;
		this.examDeadline = Date.now() + (remainingMilliseconds ?? session.timeLimitMinutes * 60 * 1000);
		this.countdownTimer = window.setInterval(() => {
			const remainingSeconds = Math.max(0, Math.ceil((this.examDeadline - Date.now()) / 1000));
			model.setProperty("/remainingTimeSeconds", remainingSeconds);
			model.setProperty("/timerText", this.formatTime(remainingSeconds));
			if (remainingSeconds === 0) {
				this.clearCountdown();
				void this.submitAutomatically(model.getData() as QuizSessionModel);
			}
		}, 1000);
	}

	private async submitAutomatically(session: QuizSession): Promise<void> {
		(this.byId("examAbandonDialog") as Dialog).close();
		(this.byId("examSubmitDialog") as Dialog).close();
		await this.submitExam(session, true);
	}

	private submitIfExpired(): boolean {
		if (!this.examDeadline || Date.now() < this.examDeadline) {
			return false;
		}
		void this.submitAutomatically(this.getSessionModel().getData() as QuizSessionModel);
		return true;
	}

	private async submitExam(session: QuizSession, automatic: boolean): Promise<void> {
		const model = this.getSessionModel();
		if (model.getProperty("/busy") || this.submittingExam) {
			return;
		}

		this.submittingExam = true;
		this.clearCountdown();
		model.setProperty("/busy", true);
		const router = this.getRouter();
		router.stop();
		let failures: LearningProgressUpdateFailure[] = [];
		try {
			if (automatic) {
				const bundle = await this.getResourceBundle();
				MessageToast.show(`${bundle.getText("timeExpired")} ${bundle.getText("quizSubmittedAutomatically")}`);
			}
			failures = await this.updateExamLearningProgress(session, automatic);
		} catch (error) {
			failures = [{questionId: "", error}];
		} finally {
			model.setProperty("/busy", false);
			this.submittingExam = false;
			this.activeExamTestId = undefined;
			this.playHash = "";
			router.initialize(true);
		}

		this.finishQuiz(session);
		if (failures.length > 0) {
			const bundle = await this.getResourceBundle();
			const details = getErrorMessage(failures[0].error);
			MessageBox.error([bundle.getText("examSubmissionError"), details].filter(Boolean).join("\n\n"));
		}
	}

	private async updateExamLearningProgress(
		session: QuizSession,
		automatic: boolean
	): Promise<LearningProgressUpdateFailure[]> {
		const result = QuizService.evaluateSession(session);
		const quizService = this.getOwnerComponent().getQuizService();
		const failures: LearningProgressUpdateFailure[] = [];

		for (let index = 0; index < session.questions.length; index += 1) {
			const question = session.questions[index];
			const outcome = result.questions[index];
			if (!question || !outcome) {
				throw new Error("The exam result did not include every question in the session.");
			}
			if (!outcome.answered && !automatic) {
				continue;
			}

			try {
				if (outcome.answered && outcome.isCorrect) {
					await quizService.setQuestionCorrect(question.TestId, question.QuestionId);
				} else {
					await quizService.setQuestionIncorrect(question.TestId, question.QuestionId);
				}
			} catch (error) {
				failures.push({questionId: question.QuestionId, error});
			}
		}

		return failures;
	}

	private async showLearningProgressUpdateErrors(failures: LearningProgressUpdateFailure[]): Promise<void> {
		if (failures.length === 0) {
			return;
		}

		const bundle = await this.getResourceBundle();
		const firstFailure = failures[0];
		const details = firstFailure
			? `${firstFailure.questionId}: ${getErrorMessage(firstFailure.error) || bundle.getText("serviceError")}`
			: bundle.getText("serviceError");
		MessageBox.error(
			bundle.getText("learningProgressUpdateError", [String(failures.length), details])
		);
	}

	private clearCountdown(): void {
		if (this.countdownTimer !== undefined) {
			window.clearInterval(this.countdownTimer);
			this.countdownTimer = undefined;
		}
		this.examDeadline = 0;
	}

	private clearFeedbackTimer(): void {
		if (this.feedbackTimer !== undefined) {
			window.clearTimeout(this.feedbackTimer);
			this.feedbackTimer = undefined;
		}
	}

	private clearTimers(): void {
		this.clearCountdown();
		this.clearFeedbackTimer();
	}

	private formatTime(seconds: number): string {
		const minutes = Math.floor(seconds / 60);
		const remainingSeconds = seconds % 60;
		return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
	}

	private async updateProgress(): Promise<void> {
		const model = this.getSessionModel();
		const session = model.getData() as QuizSessionModel;
		const bundle = await this.getResourceBundle();
		if (model.getData() !== session) {
			return;
		}
		const total = session.questions.length;
		const answered = QuizService.getAnsweredQuestionCount(session);
		model.setProperty("/progressPercent", total ? Math.round((answered / total) * 100) : 0);
		model.setProperty(
			"/progressText",
			bundle.getText("questionProgress", [answered, total])
		);
	}

	private getSessionModel(): JSONModel {
		return this.getOwnerComponent().getModel("session") as JSONModel;
	}
}
