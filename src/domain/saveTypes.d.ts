export interface SavedExperience {
	actionLevel: number;
	experience: number;
	totalExperience?: number;
	completionCount?: number;
}

export interface SavedActionExperience extends SavedExperience {
	actionId: number;
}

export interface SavedLocationExperience extends SavedExperience {
	skillId: number;
	locationId: number;
}

export interface SavedSkillProgress {
	skillId: number;
	level: number;
	skillPoints: number;
	selectedActionId: number | null;
	selectedCategory?: string | null;
}

export interface SavedLocationProgress {
	locationId: number;
	victories: number;
	conquered: boolean;
	firstTimeRewardClaimed?: boolean;
	conqueredRewardClaimed?: boolean;
}

export interface SavedEra {
	id: number;
	level: number;
	stabilityPoints: number;
}

export interface SavedQuest {
	questId: number;
	status: string;
	completedAt?: number | null;
}

export interface SavedWizard {
	wizardId: number;
	isUnlocked: boolean;
	level: number;
	xp?: number;
	xpToNextLevel?: number;
	currentRole?: string | null;
}

export type SavedInventoryEntry = [
	itemId: number,
	quantity: number,
	saveOneFlag?: number,
];

export interface SavedBazaarStall {
	id: number;
	unlocked: boolean;
	saleType: string | null;
	target: string | null;
	lastSaleTime: number;
	accumulatedTime?: number;
}

export interface SavedLocationActivityState {
	activeLocationId?: number | null;
	progressMs?: number;
	targetTimeMs?: number;
	warpTokenApplied?: boolean;
	warpTokenPendingConsumption?: boolean;
}

export interface SavedWorldAttempt {
	id: string;
	parentId: string | null;
	sequence: number;
	worldId: number;
	definitionRevision: number;
	startedAt: number;
	endedAt?: number | null;
	completion: number;
	status: string;
}

export type SavedCollection<K extends string | number, V> =
	| [K, V][]
	| V[]
	| Record<string, V>;

export interface DecodedSave {
	version?: number;
	appVersion?: string;
	gameVersion?: string;
	timestamp: number;
	activeGameMode: string;
	lastInteraction?: number | null;
	player?: {
		gold?: number;
		guildMarks?: number;
		totalOnlineMs?: number;
		totalOfflineMs?: number;
		betaEnrolled?: boolean;
	};
	resources?: {
		amounts?: [number, number][];
	};
	xp?: {
		progress?: SavedSkillProgress[];
		actionExperience?: SavedCollection<number, SavedActionExperience>;
		locationExperience?: SavedCollection<string, SavedLocationExperience>;
	};
	skills?: {
		selectedReagents?: [number, number][];
		selectableInputAllowlists?: [number, number[]][];
		activeActionId?: number | null;
		activeAction?: unknown;
		storageBlockedActionId?: number | null;
		passiveBrewingActionId?: number | null;
	};
	inventory?: {
		items?: SavedInventoryEntry[];
		grid?: number[];
		totalFound?: [number, number][];
		examined?: number[];
		sellPreset?: string | number;
		saveOneForAllItems?: boolean;
		autoSortCriteria?: string;
	};
	quests?: {
		quests?: [number, SavedQuest][];
		pinnedQuestId?: number | null;
		autoPinEnabled?: boolean;
		openedViews?: string[];
		completedObjectiveKeys?: string[];
	};
	map?: {
		currentLocationId?: number | null;
		selectedLocationId?: number | null;
		locationProgress?: SavedCollection<number, SavedLocationProgress>;
	};
	wizards?: {
		wizards?: SavedCollection<number, SavedWizard>;
	};
	battle?: {
		loadout?: {
			commanderId?: number | null;
			apprenticeId?: number | null;
			spellTomeId?: number | null;
			combatArtifactId?: number | null;
			skillingArtifactId?: number | null;
			skillingTomeId?: number | null;
			aspectId?: number | null;
			potionId?: number | null;
			potionQuantity?: number;
			tonicId?: number | null;
			tonicQuantity?: number;
		};
		autoPotionEnabled?: boolean;
		potionInventoryReferenceMigrated?: boolean;
		tonicToggleEnabled?: boolean;
		potionAutoUsePriority?: number[];
		potionAutoUseEnabledIds?: number[];
		tonicAutoUsePriority?: number[];
		tonicAutoUseEnabledIds?: number[];
		activeLocationId?: number | null;
	};
	shop?: {
		bankSlotsPurchased?: number;
		dualBrewingPurchased?: boolean;
		epiphanyUnlockLevel?: number;
		researchStoneLevel?: number;
		diplomacyRangeLevel?: number;
		diplomacySpilloverLevel?: number;
		actionXpSpilloverPurchased?: boolean;
		fieldResearchPurchased?: boolean;
		attunementElementalSynergyPurchased?: boolean;
		autoLoadoutsPurchased?: boolean;
		bazaarItemTogglesPurchased?: boolean;
		warpControlPurchased?: boolean;
		combatScreenUnlocked?: boolean;
		wizardsScreenUnlocked?: boolean;
		levelCapLicenseLevel?: number;
		teachersPetLevel?: number;
		classSizeBonusLevel?: number;
		lectureEfficiencyLevel?: number;
		bazaarBulkSaleSliderLevel?: number;
	};
	conceptUpgrades?: {
		upgrades?: Record<string, number>;
	};
	elixirs?: {
		selectedElixirs?: Record<string, number | null>;
	};
	chronomancy?: {
		eras?: SavedEra[];
		warpControlEnabled?: boolean;
		selectedWarpActionId?: number | null;
		selectedStabilizeActionId?: number | null;
	};
	sigilry?: {
		stunRemaining?: number;
		stunTotal?: number;
		pausedActionId?: number | null;
		selectedSubstrates?: Record<string, string | null>;
	};
	scavenging?: {
		state?: SavedLocationActivityState | null;
	};
	diplomacy?: {
		state?: SavedLocationActivityState | null;
	};
	appraisal?: {
		selectedStudyItemId?: number | null;
		selectedStudyActionId?: number | null;
		studyItemAllowlists?: [number, number[]][];
		continueAppraising?: boolean;
		isStudying?: boolean;
		studyProgressMs?: number;
		studyTargetMs?: number;
	};
	mercantile?: {
		purchasedNodes?: Record<string, number>;
	};
	bazaar?: {
		prestige?: number;
		interest?: number;
		interestProgress?: number;
		bulkSaleMult?: number;
		leaveOnePerStack?: boolean;
		unlockedSaleTypes?: string[];
		unlockedTargets?: string[];
		bazaarEligibleItems?: number[];
		bazaarDisabledItems?: number[];
		bazaarLiquidationAllowedItems?: number[];
		stalls?: SavedBazaarStall[];
	};
	unlock?: {
		unlockedSkills?: number[];
	};
	actionUnlock?: {
		unlockedActions?: number[];
	};
	guildShop?: {
		purchases?: Record<string, number>;
	};
	iap?: {
		purchasedPacks?: number[];
		xsolla?: unknown;
	};
	vip?: Record<string, unknown>;
	ads?: {
		bonusActiveUntil?: number | null;
		lastDailyRewardDay?: string | null;
		lastReminderDismissedDay?: string | null;
	};
	mana?: {
		currentMana?: number;
		pausedActionId?: number | null;
		actionStartedSincePause?: boolean;
	};
	research?: {
		epiphanyBuildupProgress?: Record<string, number>;
		fieldResearchSpendRate?: number;
	};
	cauldron?: {
		unlocked?: boolean;
		burningEnabled?: boolean;
		hearthUnlocked?: boolean;
		crucibleUnlocked?: boolean;
		hearthEnabled?: boolean;
		crucibleEnabled?: boolean;
		combustionEfficiencyLevel?: number;
		skillElementPriority?: [number, string[]][];
		runeAllowlist?: number[];
		fuelAllowlist?: number[];
		catalystAllowlist?: number[];
		energyBalanceVersion?: number;
		fuelEnergyBuffer?: number;
		catalystEnergyBuffer?: number;
		burnProgressMs?: number;
		currentElement?: string | null;
		currentTier?: number;
	};
	spirits?: {
		selectedSpirits?: Record<string, number | null>;
		passiveAnchoringElapsed?: number;
		unlockedSlotIds?: number[];
	};
	academy?: {
		selfStudyMultiplier?: number;
		currentTopicSkillId?: number | null;
		passiveStartTimestamp?: number;
		activeTimeAccumulatedMs?: number;
		teachersPetFavoriteWizardIds?: number[];
		currentClassWizardIds?: number[];
		lastLectureActionId?: number | null;
		selfStudyProgressMs?: number;
	};
	offlineGains?: {
		offlineStartedAt?: number | null;
		limitOption?: string;
		popupOption?: string;
	};
	tutorial?: Record<string, unknown>;
	navigation?: Record<string, unknown>;
	cloudSync?: {
		lastCloudSyncTime?: number | null;
	};
	autoLoadout?: Record<string, unknown>;
	versionNotes?: {
		lastSeenVersion?: string;
	};
	animus?: {
		betaEnabled?: boolean;
		enabled?: boolean;
		componentRanks?: [number, number][];
		hasShownRunIntroduction?: boolean;
		selectedCoreIds?: (number | null)[];
		selectedModuleIds?: (number | null)[];
		moduleLoadouts?: unknown[];
		coreActionConfigs?: unknown[];
		coreResonance?: unknown[];
		activeAction?: unknown;
		schedulerState?: { accumulatedTimeMs: number[]; pendingSocket: number | null };
		sigilryRecoveryRemainingMs?: number;
	};
	worldEngine?: {
		schema?: number;
		legacyPending?: boolean;
		unlocked?: boolean;
		worldsUnlocked?: boolean;
		earnedPoints?: number;
		allocated?: number[];
		discovered?: number[];
		respecCredits?: number;
		respecRefillAt?: number | null;
		claimedVipRespecPacks?: number[];
		claimedThreshold?: number;
		cycle?: number;
		firstClears?: number[];
		rosterCycle?: { number: number; worlds: number[]; completed: number[] };
		revision?: number;
		attempt?: SavedWorldAttempt | null;
		history?: unknown[];
	};
	[k: string]: unknown;
}
