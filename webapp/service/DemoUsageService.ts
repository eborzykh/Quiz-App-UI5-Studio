import type {Quiz} from "./QuizService";
import UsageService, {type UsageRecord} from "./UsageService";
import DemoDataStore from "./DemoDataStore";
import DemoQuizService from "./DemoQuizService";

export default class DemoUsageService extends UsageService {
	public constructor(
		private readonly store: DemoDataStore,
		private readonly demoQuizService: DemoQuizService
	) {
		super(null, demoQuizService);
	}

	public override async getWelcomePageData(quizzes: Quiz[]) {
		const [usages, currentUser] = await Promise.all([
			this.store.getUsageRecords(),
			this.demoQuizService.getCurrentUser()
		]);
		return UsageService.buildWelcomePageData(quizzes, usages, currentUser);
	}

	public override async getProgressForQuizzes(quizzes: Quiz[]) {
		const [usages, currentUser]: [UsageRecord[], string] = await Promise.all([
			this.store.getUsageRecords(),
			this.demoQuizService.getCurrentUser()
		]);
		return UsageService.buildProgressForQuizzes(quizzes, usages, currentUser);
	}
}
