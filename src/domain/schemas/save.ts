import { z } from "zod";
import type {
	DecodedSave,
	SavedActionExperience,
	SavedBazaarStall,
	SavedCollection,
	SavedEra,
	SavedInventoryEntry,
	SavedLocationActivityState,
	SavedLocationExperience,
	SavedLocationProgress,
	SavedQuest,
	SavedSkillProgress,
	SavedWizard,
	SavedWorldAttempt,
} from "../saveTypes";

const finiteNumber = z.number();

function savedCollectionSchema<K extends string | number, V>(
	keySchema: z.ZodType<K>,
	valueSchema: z.ZodType<V>,
) {
	return z.union([
		z.array(z.tuple([keySchema, valueSchema])),
		z.array(valueSchema),
		z.record(z.string(), valueSchema),
	]) satisfies z.ZodType<SavedCollection<K, V>>;
}

export const CloudCompressedSaveSchema = z.object({
	c: z.literal(1),
	k: z.array(z.string()),
	d: z.record(z.string(), z.unknown()),
});

const SavedActionExperienceSchema: z.ZodType<SavedActionExperience> = z.looseObject({
	actionId: finiteNumber,
	actionLevel: finiteNumber,
	experience: finiteNumber,
	totalExperience: finiteNumber.optional(),
	completionCount: finiteNumber.optional(),
});

const SavedLocationExperienceSchema: z.ZodType<SavedLocationExperience> = z.looseObject({
	skillId: finiteNumber,
	locationId: finiteNumber,
	actionLevel: finiteNumber,
	experience: finiteNumber,
	totalExperience: finiteNumber.optional(),
	completionCount: finiteNumber.optional(),
});

const SavedSkillProgressSchema: z.ZodType<SavedSkillProgress> = z.looseObject({
	skillId: finiteNumber,
	level: finiteNumber,
	skillPoints: finiteNumber,
	selectedActionId: finiteNumber.nullable(),
	selectedCategory: z.string().nullable().optional(),
});

const SavedLocationProgressSchema: z.ZodType<SavedLocationProgress> = z.looseObject({
	locationId: finiteNumber,
	victories: finiteNumber,
	conquered: z.boolean(),
	firstTimeRewardClaimed: z.boolean().optional(),
	conqueredRewardClaimed: z.boolean().optional(),
});

const SavedEraSchema: z.ZodType<SavedEra> = z.looseObject({
	id: finiteNumber,
	level: finiteNumber,
	stabilityPoints: finiteNumber,
});

const SavedQuestSchema: z.ZodType<SavedQuest> = z.looseObject({
	questId: finiteNumber,
	status: z.string(),
	completedAt: finiteNumber.nullable().optional(),
});

const SavedWizardSchema: z.ZodType<SavedWizard> = z.looseObject({
	wizardId: finiteNumber,
	isUnlocked: z.boolean(),
	level: finiteNumber,
	xp: finiteNumber.optional(),
	xpToNextLevel: finiteNumber.optional(),
	currentRole: z.string().nullable().optional(),
});

const SavedInventoryEntrySchema: z.ZodType<SavedInventoryEntry> = z.union([
	z.tuple([finiteNumber, finiteNumber]),
	z.tuple([finiteNumber, finiteNumber, finiteNumber]),
]);

const SavedBazaarStallSchema: z.ZodType<SavedBazaarStall> = z.looseObject({
	id: finiteNumber,
	unlocked: z.boolean(),
	saleType: z.string().nullable(),
	target: z.string().nullable(),
	lastSaleTime: finiteNumber,
	accumulatedTime: finiteNumber.optional(),
});

const SavedLocationActivityStateSchema: z.ZodType<SavedLocationActivityState> = z.looseObject({
	activeLocationId: finiteNumber.nullable().optional(),
	progressMs: finiteNumber.optional(),
	targetTimeMs: finiteNumber.optional(),
	warpTokenApplied: z.boolean().optional(),
	warpTokenPendingConsumption: z.boolean().optional(),
});

const SavedWorldAttemptSchema: z.ZodType<SavedWorldAttempt> = z.looseObject({
	id: z.string(),
	parentId: z.string().nullable(),
	sequence: finiteNumber,
	worldId: finiteNumber,
	definitionRevision: finiteNumber,
	startedAt: finiteNumber,
	endedAt: finiteNumber.nullable().optional(),
	completion: finiteNumber,
	status: z.string(),
});

export const DecodedSaveSchema = z.looseObject({
	version: finiteNumber.optional(),
	appVersion: z.string().optional(),
	gameVersion: z.string().optional(),
	timestamp: finiteNumber,
	activeGameMode: z.string(),
	lastInteraction: finiteNumber.nullable().optional(),
	player: z
		.looseObject({
			gold: finiteNumber.optional(),
			guildMarks: finiteNumber.optional(),
			totalOnlineMs: finiteNumber.optional(),
			totalOfflineMs: finiteNumber.optional(),
			betaEnrolled: z.boolean().optional(),
		})
		.optional(),
	resources: z
		.looseObject({
			amounts: z.array(z.tuple([finiteNumber, finiteNumber])).optional(),
		})
		.optional(),
	xp: z
		.looseObject({
			progress: z.array(SavedSkillProgressSchema).optional(),
			actionExperience: savedCollectionSchema(
				finiteNumber,
				SavedActionExperienceSchema,
			).optional(),
			locationExperience: savedCollectionSchema(
				z.string(),
				SavedLocationExperienceSchema,
			).optional(),
		})
		.optional(),
	skills: z
		.looseObject({
			selectedReagents: z.array(z.tuple([finiteNumber, finiteNumber])).optional(),
			selectableInputAllowlists: z
				.array(z.tuple([finiteNumber, z.array(finiteNumber)]))
				.optional(),
			activeActionId: finiteNumber.nullable().optional(),
			activeAction: z.unknown().optional(),
			storageBlockedActionId: finiteNumber.nullable().optional(),
			passiveBrewingActionId: finiteNumber.nullable().optional(),
		})
		.optional(),
	inventory: z
		.looseObject({
			items: z.array(SavedInventoryEntrySchema).optional(),
			grid: z.array(finiteNumber).optional(),
			totalFound: z.array(z.tuple([finiteNumber, finiteNumber])).optional(),
			examined: z.array(finiteNumber).optional(),
			sellPreset: z.union([z.string(), finiteNumber]).optional(),
			saveOneForAllItems: z.boolean().optional(),
			autoSortCriteria: z.string().optional(),
		})
		.optional(),
	quests: z
		.looseObject({
			quests: z.array(z.tuple([finiteNumber, SavedQuestSchema])).optional(),
			pinnedQuestId: finiteNumber.nullable().optional(),
			autoPinEnabled: z.boolean().optional(),
			openedViews: z.array(z.string()).optional(),
			completedObjectiveKeys: z.array(z.string()).optional(),
		})
		.optional(),
	map: z
		.looseObject({
			currentLocationId: finiteNumber.nullable().optional(),
			selectedLocationId: finiteNumber.nullable().optional(),
			locationProgress: savedCollectionSchema(
				finiteNumber,
				SavedLocationProgressSchema,
			).optional(),
		})
		.optional(),
	wizards: z
		.looseObject({
			wizards: savedCollectionSchema(finiteNumber, SavedWizardSchema).optional(),
		})
		.optional(),
	battle: z
		.looseObject({
			loadout: z
				.looseObject({
					commanderId: finiteNumber.nullable().optional(),
					apprenticeId: finiteNumber.nullable().optional(),
					spellTomeId: finiteNumber.nullable().optional(),
					combatArtifactId: finiteNumber.nullable().optional(),
					skillingArtifactId: finiteNumber.nullable().optional(),
					skillingTomeId: finiteNumber.nullable().optional(),
					aspectId: finiteNumber.nullable().optional(),
					potionId: finiteNumber.nullable().optional(),
					potionQuantity: finiteNumber.optional(),
					tonicId: finiteNumber.nullable().optional(),
					tonicQuantity: finiteNumber.optional(),
				})
				.optional(),
			autoPotionEnabled: z.boolean().optional(),
			potionInventoryReferenceMigrated: z.boolean().optional(),
			tonicToggleEnabled: z.boolean().optional(),
			potionAutoUsePriority: z.array(finiteNumber).optional(),
			potionAutoUseEnabledIds: z.array(finiteNumber).optional(),
			tonicAutoUsePriority: z.array(finiteNumber).optional(),
			tonicAutoUseEnabledIds: z.array(finiteNumber).optional(),
			activeLocationId: finiteNumber.nullable().optional(),
		})
		.optional(),
	shop: z
		.looseObject({
			bankSlotsPurchased: finiteNumber.optional(),
			dualBrewingPurchased: z.boolean().optional(),
			epiphanyUnlockLevel: finiteNumber.optional(),
			researchStoneLevel: finiteNumber.optional(),
			diplomacyRangeLevel: finiteNumber.optional(),
			diplomacySpilloverLevel: finiteNumber.optional(),
			actionXpSpilloverPurchased: z.boolean().optional(),
			fieldResearchPurchased: z.boolean().optional(),
			attunementElementalSynergyPurchased: z.boolean().optional(),
			autoLoadoutsPurchased: z.boolean().optional(),
			bazaarItemTogglesPurchased: z.boolean().optional(),
			warpControlPurchased: z.boolean().optional(),
			combatScreenUnlocked: z.boolean().optional(),
			wizardsScreenUnlocked: z.boolean().optional(),
			levelCapLicenseLevel: finiteNumber.optional(),
			teachersPetLevel: finiteNumber.optional(),
			classSizeBonusLevel: finiteNumber.optional(),
			lectureEfficiencyLevel: finiteNumber.optional(),
			bazaarBulkSaleSliderLevel: finiteNumber.optional(),
		})
		.optional(),
	conceptUpgrades: z
		.looseObject({
			upgrades: z.record(z.string(), finiteNumber).optional(),
		})
		.optional(),
	elixirs: z
		.looseObject({
			selectedElixirs: z.record(z.string(), finiteNumber.nullable()).optional(),
		})
		.optional(),
	chronomancy: z
		.looseObject({
			eras: z.array(SavedEraSchema).optional(),
			warpControlEnabled: z.boolean().optional(),
			selectedWarpActionId: finiteNumber.nullable().optional(),
			selectedStabilizeActionId: finiteNumber.nullable().optional(),
		})
		.optional(),
	sigilry: z
		.looseObject({
			stunRemaining: finiteNumber.optional(),
			stunTotal: finiteNumber.optional(),
			pausedActionId: finiteNumber.nullable().optional(),
			selectedSubstrates: z.record(z.string(), z.string().nullable()).optional(),
		})
		.optional(),
	scavenging: z
		.looseObject({
			state: SavedLocationActivityStateSchema.nullable().optional(),
		})
		.optional(),
	diplomacy: z
		.looseObject({
			state: SavedLocationActivityStateSchema.nullable().optional(),
		})
		.optional(),
	appraisal: z
		.looseObject({
			selectedStudyItemId: finiteNumber.nullable().optional(),
			selectedStudyActionId: finiteNumber.nullable().optional(),
			studyItemAllowlists: z
				.array(z.tuple([finiteNumber, z.array(finiteNumber)]))
				.optional(),
			continueAppraising: z.boolean().optional(),
			isStudying: z.boolean().optional(),
			studyProgressMs: finiteNumber.optional(),
			studyTargetMs: finiteNumber.optional(),
		})
		.optional(),
	mercantile: z
		.looseObject({
			purchasedNodes: z.record(z.string(), finiteNumber).optional(),
		})
		.optional(),
	bazaar: z
		.looseObject({
			prestige: finiteNumber.optional(),
			interest: finiteNumber.optional(),
			interestProgress: finiteNumber.optional(),
			bulkSaleMult: finiteNumber.optional(),
			leaveOnePerStack: z.boolean().optional(),
			unlockedSaleTypes: z.array(z.string()).optional(),
			unlockedTargets: z.array(z.string()).optional(),
			bazaarEligibleItems: z.array(finiteNumber).optional(),
			bazaarDisabledItems: z.array(finiteNumber).optional(),
			bazaarLiquidationAllowedItems: z.array(finiteNumber).optional(),
			stalls: z.array(SavedBazaarStallSchema).optional(),
		})
		.optional(),
	unlock: z
		.looseObject({
			unlockedSkills: z.array(finiteNumber).optional(),
		})
		.optional(),
	actionUnlock: z
		.looseObject({
			unlockedActions: z.array(finiteNumber).optional(),
		})
		.optional(),
	guildShop: z
		.looseObject({
			purchases: z.record(z.string(), finiteNumber).optional(),
		})
		.optional(),
	iap: z
		.looseObject({
			purchasedPacks: z.array(finiteNumber).optional(),
			xsolla: z.unknown().optional(),
		})
		.optional(),
	vip: z.record(z.string(), z.unknown()).optional(),
	ads: z
		.looseObject({
			bonusActiveUntil: finiteNumber.nullable().optional(),
			lastDailyRewardDay: z.string().nullable().optional(),
			lastReminderDismissedDay: z.string().nullable().optional(),
		})
		.optional(),
	mana: z
		.looseObject({
			currentMana: finiteNumber.optional(),
			pausedActionId: finiteNumber.nullable().optional(),
			actionStartedSincePause: z.boolean().optional(),
		})
		.optional(),
	research: z
		.looseObject({
			epiphanyBuildupProgress: z.record(z.string(), finiteNumber).optional(),
			fieldResearchSpendRate: finiteNumber.optional(),
		})
		.optional(),
	cauldron: z
		.looseObject({
			unlocked: z.boolean().optional(),
			burningEnabled: z.boolean().optional(),
			hearthUnlocked: z.boolean().optional(),
			crucibleUnlocked: z.boolean().optional(),
			hearthEnabled: z.boolean().optional(),
			crucibleEnabled: z.boolean().optional(),
			combustionEfficiencyLevel: finiteNumber.optional(),
			skillElementPriority: z.array(z.tuple([finiteNumber, z.array(z.string())])).optional(),
			runeAllowlist: z.array(finiteNumber).optional(),
			fuelAllowlist: z.array(finiteNumber).optional(),
			catalystAllowlist: z.array(finiteNumber).optional(),
			energyBalanceVersion: finiteNumber.optional(),
			fuelEnergyBuffer: finiteNumber.optional(),
			catalystEnergyBuffer: finiteNumber.optional(),
			burnProgressMs: finiteNumber.optional(),
			currentElement: z.string().nullable().optional(),
			currentTier: finiteNumber.optional(),
		})
		.optional(),
	spirits: z
		.looseObject({
			selectedSpirits: z.record(z.string(), finiteNumber.nullable()).optional(),
			passiveAnchoringElapsed: finiteNumber.optional(),
			unlockedSlotIds: z.array(finiteNumber).optional(),
		})
		.optional(),
	academy: z
		.looseObject({
			selfStudyMultiplier: finiteNumber.optional(),
			currentTopicSkillId: finiteNumber.nullable().optional(),
			passiveStartTimestamp: finiteNumber.optional(),
			activeTimeAccumulatedMs: finiteNumber.optional(),
			teachersPetFavoriteWizardIds: z.array(finiteNumber).optional(),
			currentClassWizardIds: z.array(finiteNumber).optional(),
			lastLectureActionId: finiteNumber.nullable().optional(),
			selfStudyProgressMs: finiteNumber.optional(),
		})
		.optional(),
	offlineGains: z
		.looseObject({
			offlineStartedAt: finiteNumber.nullable().optional(),
			limitOption: z.string().optional(),
			popupOption: z.string().optional(),
		})
		.optional(),
	tutorial: z.record(z.string(), z.unknown()).optional(),
	navigation: z.record(z.string(), z.unknown()).optional(),
	cloudSync: z
		.looseObject({
			lastCloudSyncTime: finiteNumber.nullable().optional(),
		})
		.optional(),
	autoLoadout: z.record(z.string(), z.unknown()).optional(),
	versionNotes: z
		.looseObject({
			lastSeenVersion: z.string().optional(),
		})
		.optional(),
	animus: z
		.looseObject({
			betaEnabled: z.boolean().optional(),
			enabled: z.boolean().optional(),
			componentRanks: z.array(z.tuple([finiteNumber, finiteNumber])).optional(),
			hasShownRunIntroduction: z.boolean().optional(),
			selectedCoreIds: z.array(finiteNumber.nullable()).optional(),
			selectedModuleIds: z.array(finiteNumber.nullable()).optional(),
			moduleLoadouts: z.array(z.unknown()).optional(),
			coreActionConfigs: z.array(z.unknown()).optional(),
			coreResonance: z.array(z.unknown()).optional(),
			activeAction: z.unknown().optional(),
			schedulerState: z
				.looseObject({
					accumulatedTimeMs: z.array(finiteNumber),
					pendingSocket: finiteNumber.nullable(),
				})
				.optional(),
			sigilryRecoveryRemainingMs: finiteNumber.optional(),
		})
		.optional(),
	worldEngine: z
		.looseObject({
			schema: finiteNumber.optional(),
			legacyPending: z.boolean().optional(),
			unlocked: z.boolean().optional(),
			worldsUnlocked: z.boolean().optional(),
			earnedPoints: finiteNumber.optional(),
			allocated: z.array(finiteNumber).optional(),
			discovered: z.array(finiteNumber).optional(),
			respecCredits: finiteNumber.optional(),
			respecRefillAt: finiteNumber.nullable().optional(),
			claimedVipRespecPacks: z.array(finiteNumber).optional(),
			claimedThreshold: finiteNumber.optional(),
			cycle: finiteNumber.optional(),
			firstClears: z.array(finiteNumber).optional(),
			rosterCycle: z
				.looseObject({
					number: finiteNumber,
					worlds: z.array(finiteNumber),
					completed: z.array(finiteNumber),
				})
				.optional(),
			revision: finiteNumber.optional(),
			attempt: SavedWorldAttemptSchema.nullable().optional(),
			history: z.array(z.unknown()).optional(),
		})
		.optional(),
}) satisfies z.ZodType<DecodedSave>;
