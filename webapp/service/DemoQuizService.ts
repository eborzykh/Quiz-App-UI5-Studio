import DemoDataStore from "./DemoDataStore";
import QuizService, {type Quiz, type QuizPart, type QuizQuestion} from "./QuizService";

export default class DemoQuizService extends QuizService {
	public constructor(private readonly store: DemoDataStore) {
		super();
	}

	public override async getCurrentUser(): Promise<string> {
		return (await this.store.getFixture()).currentUser;
	}

	public override async getQuizzes(): Promise<Quiz[]> {
		const fixture = await this.store.getFixture();
		return fixture.quizzes
			.filter((quiz) => quiz.Published === "X" || quiz.UploadBy === fixture.currentUser)
			.sort((left, right) => left.Description.localeCompare(right.Description))
			.map((quiz) => ({...quiz}));
	}

	public override async getQuiz(testId: string): Promise<Quiz | undefined> {
		return (await this.getQuizzes()).find((quiz) => quiz.TestId === testId);
	}

	public override async publishQuiz(testId: string): Promise<void> {
		await this.updatePublicationStatus(testId, "X");
	}

	public override async unpublishQuiz(testId: string): Promise<void> {
		await this.updatePublicationStatus(testId, "");
	}

	public override async setQuestionCorrect(testId: string, questionId: string): Promise<void> {
		await this.store.updateQuestionProgress(testId, questionId, true);
	}

	public override async setQuestionIncorrect(testId: string, questionId: string): Promise<void> {
		await this.store.updateQuestionProgress(testId, questionId, false);
	}

	public override async getParts(testId: string): Promise<QuizPart[]> {
		const fixture = await this.store.getFixture();
		return fixture.parts
			.filter((part) => part.TestId === testId)
			.sort((left, right) => left.Sort.localeCompare(right.Sort, undefined, {numeric: true}))
			.map((part) => ({...part}));
	}

	public override async getQuestions(testId: string): Promise<QuizQuestion[]> {
		const fixture = await this.store.getFixture();
		return fixture.questions
			.filter((question) => question.TestId === testId)
			.sort((left, right) => left.SortQuestion.localeCompare(right.SortQuestion, undefined, {numeric: true}))
			.map((question) => ({
				...question,
				to_Variant: {
					results: [...question.to_Variant.results]
						.sort((left, right) => left.VariantId.localeCompare(right.VariantId, undefined, {numeric: true}))
						.map((variant) => ({...variant}))
				}
			}));
	}

	private async updatePublicationStatus(testId: string, published: "X" | ""): Promise<void> {
		const fixture = await this.store.getFixture();
		const quiz = fixture.quizzes.find(
			(item) => item.TestId === testId && item.UploadBy === fixture.currentUser
		);
		if (!quiz) {
			throw new Error(`Demo quiz ${testId} is not owned by the current user.`);
		}
		quiz.Published = published;
	}
}
