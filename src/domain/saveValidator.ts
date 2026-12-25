import type { DecodedSave } from "./saveTypes";

export interface CloudCompressedSave {
	c: 1;
	k: string[];
	d: Record<string, unknown>;
}

interface ValidationFailure {
	ok: false;
	path: string;
	message: string;
}

interface ValidationSuccess {
	ok: true;
	data: DecodedSave;
}

export type SaveValidationResult = ValidationSuccess | ValidationFailure;

type Checker = (value: unknown, path: string) => ValidationFailure | null;

function fail(path: string, message: string): ValidationFailure {
	return { ok: false, path, message };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isFiniteNum(value: unknown): value is number {
	return typeof value === "number" && Number.isFinite(value);
}

function joinPath(base: string, seg: string | number): string {
	return base ? `${base}.${seg}` : String(seg);
}

const checkNum: Checker = (v, p) => (isFiniteNum(v) ? null : fail(p, "expected number"));
const checkStr: Checker = (v, p) => (typeof v === "string" ? null : fail(p, "expected string"));
const checkBool: Checker = (v, p) => (typeof v === "boolean" ? null : fail(p, "expected boolean"));
const checkAny: Checker = () => null;

const nullable =
	(inner: Checker): Checker =>
	(v, p) =>
		v === null ? null : inner(v, p);

const opt =
	(inner: Checker): Checker =>
	(v, p) =>
		v === undefined ? null : inner(v, p);

const optNull = (inner: Checker): Checker => opt(nullable(inner));

const arrOf =
	(item: Checker): Checker =>
	(v, p) => {
		if (!Array.isArray(v)) return fail(p, "expected array");
		for (let i = 0; i < v.length; i++) {
			const err = item(v[i], joinPath(p, i));
			if (err) return err;
		}
		return null;
	};

const tuple2 =
	(a: Checker, b: Checker): Checker =>
	(v, p) => {
		if (!Array.isArray(v) || v.length !== 2) return fail(p, "expected 2-tuple");
		return a(v[0], joinPath(p, 0)) ?? b(v[1], joinPath(p, 1));
	};

const recordOf =
	(val: Checker): Checker =>
	(v, p) => {
		if (!isPlainRecord(v)) return fail(p, "expected object");
		for (const [k, entry] of Object.entries(v)) {
			const err = val(entry, joinPath(p, k));
			if (err) return err;
		}
		return null;
	};

const looseObj =
	(fields: Record<string, Checker>): Checker =>
	(v, p) => {
		if (!isPlainRecord(v)) return fail(p, "expected object");
		for (const [k, check] of Object.entries(fields)) {
			const err = check(v[k], joinPath(p, k));
			if (err) return err;
		}
		return null;
	};

const savedCollection =
	(keyCheck: Checker, valCheck: Checker): Checker =>
	(v, p) => {
		if (Array.isArray(v)) {
			for (let i = 0; i < v.length; i++) {
				const entry = v[i];
				const ep = joinPath(p, i);
				if (Array.isArray(entry)) {
					if (entry.length !== 2) return fail(ep, "expected [key, value] tuple");
					const err = keyCheck(entry[0], joinPath(ep, 0)) ?? valCheck(entry[1], joinPath(ep, 1));
					if (err) return err;
				} else {
					const err = valCheck(entry, ep);
					if (err) return err;
				}
			}
			return null;
		}
		if (isPlainRecord(v)) {
			for (const [k, entry] of Object.entries(v)) {
				const err = valCheck(entry, joinPath(p, k));
				if (err) return err;
			}
			return null;
		}
		return fail(p, "expected array or record");
	};

const checkNumArr = arrOf(checkNum);
const checkStrArr = arrOf(checkStr);
const checkNumTuple = tuple2(checkNum, checkNum);
const checkNumRecord = recordOf(checkNum);
const checkUnknownRecord = recordOf(checkAny);

const checkInventoryEntry: Checker = (v, p) => {
	if (!Array.isArray(v) || (v.length !== 2 && v.length !== 3)) {
		return fail(p, "expected inventory tuple");
	}
	for (let i = 0; i < v.length; i++) {
		if (!isFiniteNum(v[i])) return fail(joinPath(p, i), "expected number");
	}
	return null;
};

const checkActionExp = looseObj({
	actionId: checkNum,
	actionLevel: checkNum,
	experience: checkNum,
	totalExperience: opt(checkNum),
	completionCount: opt(checkNum),
});

const checkLocationExp = looseObj({
	skillId: checkNum,
	locationId: checkNum,
	actionLevel: checkNum,
	experience: checkNum,
	totalExperience: opt(checkNum),
	completionCount: opt(checkNum),
});

const checkSkillProgress = looseObj({
	skillId: checkNum,
	level: checkNum,
	skillPoints: checkNum,
	selectedActionId: nullable(checkNum),
	selectedCategory: optNull(checkStr),
});

const checkLocationProgress = looseObj({
	locationId: checkNum,
	victories: checkNum,
	conquered: checkBool,
	firstTimeRewardClaimed: opt(checkBool),
	conqueredRewardClaimed: opt(checkBool),
});

const checkEra = looseObj({
	id: checkNum,
	level: checkNum,
	stabilityPoints: checkNum,
});

const checkQuest = looseObj({
	questId: checkNum,
	status: checkStr,
	completedAt: optNull(checkNum),
});

const checkWizard = looseObj({
	wizardId: checkNum,
	isUnlocked: checkBool,
	level: checkNum,
	xp: opt(checkNum),
	xpToNextLevel: opt(checkNum),
	currentRole: optNull(checkStr),
});

const checkBazaarStall = looseObj({
	id: checkNum,
	unlocked: checkBool,
	saleType: nullable(checkStr),
	target: nullable(checkStr),
	lastSaleTime: checkNum,
	accumulatedTime: opt(checkNum),
});

const checkLocationActivityState = looseObj({
	activeLocationId: optNull(checkNum),
	progressMs: opt(checkNum),
	targetTimeMs: opt(checkNum),
	warpTokenApplied: opt(checkBool),
	warpTokenPendingConsumption: opt(checkBool),
});

const checkWorldAttempt = looseObj({
	id: checkStr,
	parentId: nullable(checkStr),
	sequence: checkNum,
	worldId: checkNum,
	definitionRevision: checkNum,
	startedAt: checkNum,
	endedAt: optNull(checkNum),
	completion: checkNum,
	status: checkStr,
});

const checkDecodedSave = looseObj({
	version: opt(checkNum),
	appVersion: opt(checkStr),
	gameVersion: opt(checkStr),
	timestamp: checkNum,
	activeGameMode: checkStr,
	lastInteraction: optNull(checkNum),
	player: opt(
		looseObj({
			gold: opt(checkNum),
			guildMarks: opt(checkNum),
			totalOnlineMs: opt(checkNum),
			totalOfflineMs: opt(checkNum),
			betaEnrolled: opt(checkBool),
		}),
	),
	resources: opt(
		looseObj({
			amounts: opt(arrOf(checkNumTuple)),
		}),
	),
	xp: opt(
		looseObj({
			progress: opt(arrOf(checkSkillProgress)),
			actionExperience: opt(savedCollection(checkNum, checkActionExp)),
			locationExperience: opt(savedCollection(checkStr, checkLocationExp)),
		}),
	),
	skills: opt(
		looseObj({
			selectedReagents: opt(arrOf(checkNumTuple)),
			selectableInputAllowlists: opt(arrOf(tuple2(checkNum, checkNumArr))),
			activeActionId: optNull(checkNum),
			activeAction: checkAny,
			storageBlockedActionId: optNull(checkNum),
			passiveBrewingActionId: optNull(checkNum),
		}),
	),
	inventory: opt(
		looseObj({
			items: opt(arrOf(checkInventoryEntry)),
			grid: opt(checkNumArr),
			totalFound: opt(arrOf(checkNumTuple)),
			examined: opt(checkNumArr),
			sellPreset: opt((v, p) =>
				typeof v === "string" || isFiniteNum(v) ? null : fail(p, "expected string or number"),
			),
			saveOneForAllItems: opt(checkBool),
			autoSortCriteria: opt(checkStr),
		}),
	),
	quests: opt(
		looseObj({
			quests: opt(arrOf(tuple2(checkNum, checkQuest))),
			pinnedQuestId: optNull(checkNum),
			autoPinEnabled: opt(checkBool),
			openedViews: opt(checkStrArr),
			completedObjectiveKeys: opt(checkStrArr),
		}),
	),
	map: opt(
		looseObj({
			currentLocationId: optNull(checkNum),
			selectedLocationId: optNull(checkNum),
			locationProgress: opt(savedCollection(checkNum, checkLocationProgress)),
		}),
	),
	wizards: opt(
		looseObj({
			wizards: opt(savedCollection(checkNum, checkWizard)),
		}),
	),
	battle: opt(
		looseObj({
			loadout: opt(
				looseObj({
					commanderId: optNull(checkNum),
					apprenticeId: optNull(checkNum),
					spellTomeId: optNull(checkNum),
					combatArtifactId: optNull(checkNum),
					skillingArtifactId: optNull(checkNum),
					skillingTomeId: optNull(checkNum),
					aspectId: optNull(checkNum),
					potionId: optNull(checkNum),
					potionQuantity: opt(checkNum),
					tonicId: optNull(checkNum),
					tonicQuantity: opt(checkNum),
				}),
			),
			autoPotionEnabled: opt(checkBool),
			potionInventoryReferenceMigrated: opt(checkBool),
			tonicToggleEnabled: opt(checkBool),
			potionAutoUsePriority: opt(checkNumArr),
			potionAutoUseEnabledIds: opt(checkNumArr),
			tonicAutoUsePriority: opt(checkNumArr),
			tonicAutoUseEnabledIds: opt(checkNumArr),
			activeLocationId: optNull(checkNum),
		}),
	),
	shop: opt(
		looseObj({
			bankSlotsPurchased: opt(checkNum),
			dualBrewingPurchased: opt(checkBool),
			epiphanyUnlockLevel: opt(checkNum),
			researchStoneLevel: opt(checkNum),
			diplomacyRangeLevel: opt(checkNum),
			diplomacySpilloverLevel: opt(checkNum),
			actionXpSpilloverPurchased: opt(checkBool),
			fieldResearchPurchased: opt(checkBool),
			attunementElementalSynergyPurchased: opt(checkBool),
			autoLoadoutsPurchased: opt(checkBool),
			bazaarItemTogglesPurchased: opt(checkBool),
			warpControlPurchased: opt(checkBool),
			combatScreenUnlocked: opt(checkBool),
			wizardsScreenUnlocked: opt(checkBool),
			levelCapLicenseLevel: opt(checkNum),
			teachersPetLevel: opt(checkNum),
			classSizeBonusLevel: opt(checkNum),
			lectureEfficiencyLevel: opt(checkNum),
			bazaarBulkSaleSliderLevel: opt(checkNum),
		}),
	),
	conceptUpgrades: opt(looseObj({ upgrades: opt(checkNumRecord) })),
	elixirs: opt(looseObj({ selectedElixirs: opt(recordOf(nullable(checkNum))) })),
	chronomancy: opt(
		looseObj({
			eras: opt(arrOf(checkEra)),
			warpControlEnabled: opt(checkBool),
			selectedWarpActionId: optNull(checkNum),
			selectedStabilizeActionId: optNull(checkNum),
		}),
	),
	sigilry: opt(
		looseObj({
			stunRemaining: opt(checkNum),
			stunTotal: opt(checkNum),
			pausedActionId: optNull(checkNum),
			selectedSubstrates: opt(recordOf(nullable(checkStr))),
		}),
	),
	scavenging: opt(looseObj({ state: optNull(checkLocationActivityState) })),
	diplomacy: opt(looseObj({ state: optNull(checkLocationActivityState) })),
	appraisal: opt(
		looseObj({
			selectedStudyItemId: optNull(checkNum),
			selectedStudyActionId: optNull(checkNum),
			studyItemAllowlists: opt(arrOf(tuple2(checkNum, checkNumArr))),
			continueAppraising: opt(checkBool),
			isStudying: opt(checkBool),
			studyProgressMs: opt(checkNum),
			studyTargetMs: opt(checkNum),
		}),
	),
	mercantile: opt(looseObj({ purchasedNodes: opt(checkNumRecord) })),
	bazaar: opt(
		looseObj({
			prestige: opt(checkNum),
			interest: opt(checkNum),
			interestProgress: opt(checkNum),
			bulkSaleMult: opt(checkNum),
			leaveOnePerStack: opt(checkBool),
			unlockedSaleTypes: opt(checkStrArr),
			unlockedTargets: opt(checkStrArr),
			bazaarEligibleItems: opt(checkNumArr),
			bazaarDisabledItems: opt(checkNumArr),
			bazaarLiquidationAllowedItems: opt(checkNumArr),
			stalls: opt(arrOf(checkBazaarStall)),
		}),
	),
	unlock: opt(looseObj({ unlockedSkills: opt(checkNumArr) })),
	actionUnlock: opt(looseObj({ unlockedActions: opt(checkNumArr) })),
	guildShop: opt(looseObj({ purchases: opt(checkNumRecord) })),
	iap: opt(
		looseObj({
			purchasedPacks: opt(checkNumArr),
			xsolla: checkAny,
		}),
	),
	vip: opt(checkUnknownRecord),
	ads: opt(
		looseObj({
			bonusActiveUntil: optNull(checkNum),
			lastDailyRewardDay: optNull(checkStr),
			lastReminderDismissedDay: optNull(checkStr),
		}),
	),
	mana: opt(
		looseObj({
			currentMana: opt(checkNum),
			pausedActionId: optNull(checkNum),
			actionStartedSincePause: opt(checkBool),
		}),
	),
	research: opt(
		looseObj({
			epiphanyBuildupProgress: opt(checkNumRecord),
			fieldResearchSpendRate: opt(checkNum),
		}),
	),
	cauldron: opt(
		looseObj({
			unlocked: opt(checkBool),
			burningEnabled: opt(checkBool),
			hearthUnlocked: opt(checkBool),
			crucibleUnlocked: opt(checkBool),
			hearthEnabled: opt(checkBool),
			crucibleEnabled: opt(checkBool),
			combustionEfficiencyLevel: opt(checkNum),
			skillElementPriority: opt(arrOf(tuple2(checkNum, checkStrArr))),
			runeAllowlist: opt(checkNumArr),
			fuelAllowlist: opt(checkNumArr),
			catalystAllowlist: opt(checkNumArr),
			energyBalanceVersion: opt(checkNum),
			fuelEnergyBuffer: opt(checkNum),
			catalystEnergyBuffer: opt(checkNum),
			burnProgressMs: opt(checkNum),
			currentElement: optNull(checkStr),
			currentTier: opt(checkNum),
		}),
	),
	spirits: opt(
		looseObj({
			selectedSpirits: opt(recordOf(nullable(checkNum))),
			passiveAnchoringElapsed: opt(checkNum),
			unlockedSlotIds: opt(checkNumArr),
		}),
	),
	academy: opt(
		looseObj({
			selfStudyMultiplier: opt(checkNum),
			currentTopicSkillId: optNull(checkNum),
			passiveStartTimestamp: opt(checkNum),
			activeTimeAccumulatedMs: opt(checkNum),
			teachersPetFavoriteWizardIds: opt(checkNumArr),
			currentClassWizardIds: opt(checkNumArr),
			lastLectureActionId: optNull(checkNum),
			selfStudyProgressMs: opt(checkNum),
		}),
	),
	offlineGains: opt(
		looseObj({
			offlineStartedAt: optNull(checkNum),
			limitOption: opt(checkStr),
			popupOption: opt(checkStr),
		}),
	),
	tutorial: opt(checkUnknownRecord),
	navigation: opt(checkUnknownRecord),
	cloudSync: opt(looseObj({ lastCloudSyncTime: optNull(checkNum) })),
	autoLoadout: opt(checkUnknownRecord),
	versionNotes: opt(looseObj({ lastSeenVersion: opt(checkStr) })),
	animus: opt(
		looseObj({
			betaEnabled: opt(checkBool),
			enabled: opt(checkBool),
			componentRanks: opt(arrOf(checkNumTuple)),
			hasShownRunIntroduction: opt(checkBool),
			selectedCoreIds: opt(arrOf(nullable(checkNum))),
			selectedModuleIds: opt(arrOf(nullable(checkNum))),
			moduleLoadouts: opt(arrOf(checkAny)),
			coreActionConfigs: opt(arrOf(checkAny)),
			coreResonance: opt(arrOf(checkAny)),
			activeAction: checkAny,
			schedulerState: opt(
				looseObj({
					accumulatedTimeMs: checkNumArr,
					pendingSocket: nullable(checkNum),
				}),
			),
			sigilryRecoveryRemainingMs: opt(checkNum),
		}),
	),
	worldEngine: opt(
		looseObj({
			schema: opt(checkNum),
			legacyPending: opt(checkBool),
			unlocked: opt(checkBool),
			worldsUnlocked: opt(checkBool),
			earnedPoints: opt(checkNum),
			allocated: opt(checkNumArr),
			discovered: opt(checkNumArr),
			respecCredits: opt(checkNum),
			respecRefillAt: optNull(checkNum),
			claimedVipRespecPacks: opt(checkNumArr),
			claimedThreshold: opt(checkNum),
			cycle: opt(checkNum),
			firstClears: opt(checkNumArr),
			rosterCycle: opt(
				looseObj({
					number: checkNum,
					worlds: checkNumArr,
					completed: checkNumArr,
				}),
			),
			revision: opt(checkNum),
			attempt: optNull(checkWorldAttempt),
			history: opt(arrOf(checkAny)),
		}),
	),
});

export function isCloudCompressedSave(value: unknown): value is CloudCompressedSave {
	if (!isPlainRecord(value)) return false;
	if (value.c !== 1) return false;
	if (!Array.isArray(value.k)) return false;
	for (let i = 0; i < value.k.length; i++) {
		if (typeof value.k[i] !== "string") return false;
	}
	return isPlainRecord(value.d);
}

export function validateDecodedSave(value: Record<string, unknown>): SaveValidationResult {
	const err = checkDecodedSave(value, "");
	if (err) return err;
	return { ok: true, data: value as DecodedSave };
}
