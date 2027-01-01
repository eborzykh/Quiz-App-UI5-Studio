import UIComponent from "sap/ui/core/UIComponent";
import models from "./model/models";
import Device from "sap/ui/Device";
import ODataModel from "sap/ui/model/odata/v2/ODataModel";
import JSONModel from "sap/ui/model/json/JSONModel";
import QuizService from "./service/QuizService";
import UsageService from "./service/UsageService";
import DemoDataStore from "./service/DemoDataStore";
import DemoQuizService from "./service/DemoQuizService";
import DemoUsageService from "./service/DemoUsageService";
import {createEmptyQuizSessionData} from "./model/models";

/**
 * @namespace io.github.eborzykh.quizstudio
 */
export default class Component extends UIComponent {
	public static metadata = {
		manifest: "json",
		interfaces: ["sap.ui.core.IAsyncContentCreation"]
	};

	private contentDensityClass: string;
	private quizService: QuizService;
	private usageService: UsageService;
	private demoMode: boolean;
	private demoDataStore: DemoDataStore | undefined;
	private pendingExamTestId: string | undefined;

	public init(): void {
		// call the base component's init function
		super.init();

		this.demoMode = new URLSearchParams(window.location.search).get("mode") === "demo";
		this.setModel(new JSONModel({isDemoMode: this.demoMode, startupError: ""}), "runtime");
		if (this.demoMode) {
			this.demoDataStore = new DemoDataStore();
		} else {
			this.createLiveServiceModels();
		}

		// create the device model
		this.setModel(models.createDeviceModel(), "device");
		this.setModel(new JSONModel(createEmptyQuizSessionData()), "session");
		this.setModel(new JSONModel({}), "results");

		// create the views based on the url/hash
		this.getRouter().attachBeforeRouteMatched((event) => {
			const args = event.getParameter("arguments") as {testId?: string; mode?: string} | undefined;
			if (event.getParameter("name") !== "play" || args?.mode !== "exam" || args.testId !== this.pendingExamTestId) {
				this.pendingExamTestId = undefined;
			}
		});
		this.getRouter().attachBypassed(() => {
			this.pendingExamTestId = undefined;
		});
		this.getRouter().initialize();
	}

	public getQuizService(): QuizService {
		if (!this.quizService) {
			if (this.demoMode) {
				if (!this.demoDataStore) {
					throw new Error("The demo data store has not been initialized.");
				}
				this.quizService = new DemoQuizService(this.demoDataStore);
			} else {
				this.quizService = new QuizService(this.getModel() as ODataModel);
			}
		}
		return this.quizService;
	}

	public getUsageService(): UsageService {
		if (!this.usageService) {
			if (this.demoMode) {
				const quizService = this.getQuizService();
				if (!this.demoDataStore || !(quizService instanceof DemoQuizService)) {
					throw new Error("The demo services have not been initialized.");
				}
				this.usageService = new DemoUsageService(this.demoDataStore, quizService);
			} else {
				this.usageService = new UsageService(this.getModel("usage") as ODataModel, this.getQuizService());
			}
		}
		return this.usageService;
	}

	public isDemoMode(): boolean {
		return this.demoMode;
	}

	public prepareExam(testId: string): void {
		this.pendingExamTestId = testId;
	}

	public consumePreparedExam(testId: string): boolean {
		const prepared = this.pendingExamTestId === testId;
		this.pendingExamTestId = undefined;
		return prepared;
	}

	public async reloadDemoData(): Promise<void> {
		if (!this.demoMode || !this.demoDataStore) {
			throw new Error("Demo data can only be reloaded in demo mode.");
		}
		await this.demoDataStore.reload();
	}

	public setStartupError(message: string): void {
		(this.getModel("runtime") as JSONModel).setProperty("/startupError", message);
	}

	public clearStartupError(): void {
		(this.getModel("runtime") as JSONModel).setProperty("/startupError", "");
	}

	private createLiveServiceModels(): void {
		const quizUri: unknown = this.getManifestEntry("/sap.app/dataSources/quizService/uri");
		const usageUri: unknown = this.getManifestEntry("/sap.app/dataSources/usageService/uri");
		if (typeof quizUri !== "string" || typeof usageUri !== "string") {
			throw new Error("The live Quiz and Usage service URLs are not configured in the manifest.");
		}
		this.setModel(new ODataModel(quizUri, {useBatch: false}));
		this.setModel(new ODataModel(usageUri, {useBatch: false}), "usage");
	}

	/**
	 * This method can be called to determine whether the sapUiSizeCompact or sapUiSizeCozy
	 * design mode class should be set, which influences the size appearance of some controls.
	 * @public
	 * @returns css class, either 'sapUiSizeCompact' or 'sapUiSizeCozy' - or an empty string if no css class should be set
	 */
	public getContentDensityClass(): string {
		if (this.contentDensityClass === undefined) {
			// check whether FLP has already set the content density class; do nothing in this case
			if (document.body.classList.contains("sapUiSizeCozy") || document.body.classList.contains("sapUiSizeCompact")) {
				this.contentDensityClass = "";
			} else if (!Device.support.touch) {
				// apply "compact" mode if touch is not supported
				this.contentDensityClass = "sapUiSizeCompact";
			} else {
				// "cozy" in case of touch support; default for most sap.m controls, but needed for desktop-first controls like sap.ui.table.Table
				this.contentDensityClass = "sapUiSizeCozy";
			}
		}
		return this.contentDensityClass;
	}
}
