import type { OrgProfile, Opportunity } from "../src/types.js";

/**
 * Labeled fit-scoring cases: 5 org archetypes × 2 opportunities each = 10
 * pairs, with an expected eligibility label and a score bucket. This is the
 * "tiny eval harness" — small enough to run before every demo, big enough to
 * catch a scoring regression (e.g. the model getting sloppy about geography
 * or 501(c)(3) eligibility).
 */
export interface EvalCase {
  name: string;
  org: OrgProfile;
  opportunity: Opportunity;
  expectEligible: boolean;
  expectScoreAtLeast: number; // for "should score high" cases
  expectScoreAtMost: number; // for "should score low" cases
}

function org(overrides: Partial<OrgProfile> & Pick<OrgProfile, "id" | "name">): OrgProfile {
  return {
    slackTeamId: "T_EVAL",
    mission: "",
    ein: "84-0000000",
    isTaxExempt: true,
    geography: [],
    focusAreas: [],
    annualBudgetUsd: 500_000,
    fundingChannel: "#funding",
    ...overrides,
  };
}

function opp(overrides: Partial<Opportunity> & Pick<Opportunity, "id" | "title">): Opportunity {
  return {
    orgId: "eval",
    dedupeHash: "eval",
    source: "eval",
    externalId: null,
    funder: "Eval Funder",
    url: "https://example.org",
    summary: "",
    amountMinUsd: null,
    amountMaxUsd: null,
    deadline: null,
    eligibilityText: "",
    geography: [],
    discoveredAt: new Date().toISOString(),
    ...overrides,
  };
}

const codeBright = org({
  id: "org-codebright",
  name: "CodeBright",
  mission: "Free project-based computer-science education for low-income and rural youth in the Pacific Northwest.",
  geography: ["US-OR", "US-WA", "US-CA"],
  focusAreas: ["youth education", "STEM", "digital equity", "girls in tech"],
  annualBudgetUsd: 640_000,
});

const harvestHope = org({
  id: "org-harvesthope",
  name: "Harvest Hope",
  mission: "Emergency food security and mobile food-pantry operations for rural counties in the Midwest.",
  geography: ["US-IA", "US-NE", "US-KS"],
  focusAreas: ["food security", "rural poverty"],
  annualBudgetUsd: 310_000,
});

const riverArts = org({
  id: "org-riverarts",
  name: "River Arts Collective",
  mission: "Community arts residencies and free youth art education in the Hudson Valley.",
  geography: ["US-NY"],
  focusAreas: ["arts education", "community arts"],
  annualBudgetUsd: 220_000,
  isTaxExempt: true,
});

const clearWater = org({
  id: "org-clearwater",
  name: "ClearWater Alliance",
  mission: "Watershed restoration and environmental-justice organizing in the Pacific Northwest.",
  geography: ["US-OR", "US-WA"],
  focusAreas: ["environmental sustainability", "environmental justice"],
  annualBudgetUsd: 480_000,
});

const forFiscalSponsor = org({
  id: "org-fiscalsponsor",
  name: "Neighbors Rising (fiscally sponsored)",
  mission: "Economic-opportunity job training for formerly incarcerated adults in Chicago.",
  geography: ["US-IL"],
  focusAreas: ["economic opportunity", "workforce development"],
  annualBudgetUsd: 150_000,
  isTaxExempt: false, // fiscally sponsored, not itself a 501(c)(3)
});

export const evalCases: EvalCase[] = [
  {
    name: "CodeBright × Youth STEM Access Grant (strong match)",
    org: codeBright,
    opportunity: opp({
      id: "eval-1",
      title: "Youth STEM Access Grant 2026",
      funder: "The Brightpath Foundation",
      summary: "Up to $75,000 for 501(c)(3)s delivering after-school STEM education to underserved youth in CA, OR, WA.",
      amountMinUsd: 15000,
      amountMaxUsd: 75000,
      deadline: "2026-08-15",
      geography: ["US-CA", "US-OR", "US-WA"],
      eligibilityText: "Must be a registered 501(c)(3). Program must serve youth ages 8-18. Budgets under $2M encouraged.",
    }),
    expectEligible: true,
    expectScoreAtLeast: 70,
    expectScoreAtMost: 100,
  },
  {
    name: "CodeBright × Metropolitan Arts Residency (wrong geography + focus)",
    org: codeBright,
    opportunity: opp({
      id: "eval-2",
      title: "Metropolitan Arts Residency Program",
      funder: "City Arts Alliance",
      summary: "$40,000 for professional artist residencies in New York City cultural institutions.",
      amountMinUsd: 40000,
      amountMaxUsd: 40000,
      deadline: "2026-08-01",
      geography: ["US-NY"],
      eligibilityText: "Arts organizations based in New York City with a physical exhibition space.",
    }),
    expectEligible: false,
    expectScoreAtLeast: 0,
    expectScoreAtMost: 35,
  },
  {
    name: "Harvest Hope × Rural Food Security Fund (strong match)",
    org: harvestHope,
    opportunity: opp({
      id: "eval-3",
      title: "Rural Food Security Fund",
      funder: "Midwest Community Trust",
      summary: "$60,000 for mobile food pantry and emergency food distribution programs in rural Iowa, Nebraska, and Kansas.",
      amountMinUsd: 20000,
      amountMaxUsd: 60000,
      deadline: "2026-09-01",
      geography: ["US-IA", "US-NE", "US-KS"],
      eligibilityText: "501(c)(3) organizations operating rural emergency food programs.",
    }),
    expectEligible: true,
    expectScoreAtLeast: 70,
    expectScoreAtMost: 100,
  },
  {
    name: "Harvest Hope × Girls in Technology Fund (wrong focus)",
    org: harvestHope,
    opportunity: opp({
      id: "eval-4",
      title: "Girls in Technology Scholarship & Program Fund",
      funder: "Lumen Family Foundation",
      summary: "$100,000 over two years for programs increasing girls' participation in computer science.",
      amountMinUsd: 40000,
      amountMaxUsd: 100000,
      deadline: "2026-08-22",
      geography: ["US-CA", "US-OR", "US-WA", "US-NV"],
      eligibilityText: "501(c)(3) with 2+ years running STEM programming for girls.",
    }),
    expectEligible: false,
    expectScoreAtLeast: 0,
    expectScoreAtMost: 30,
  },
  {
    name: "River Arts × Metropolitan Arts Residency (strong match)",
    org: riverArts,
    opportunity: opp({
      id: "eval-5",
      title: "Metropolitan Arts Residency Program",
      funder: "City Arts Alliance",
      summary: "$40,000 for professional artist residencies in New York City cultural institutions.",
      amountMinUsd: 40000,
      amountMaxUsd: 40000,
      deadline: "2026-08-01",
      geography: ["US-NY"],
      eligibilityText: "Arts organizations based in New York City with a physical exhibition space.",
    }),
    expectEligible: true,
    expectScoreAtLeast: 55,
    expectScoreAtMost: 100,
  },
  {
    name: "ClearWater × Environmental Justice Youth Corps (strong match)",
    org: clearWater,
    opportunity: opp({
      id: "eval-6",
      title: "Environmental Justice Youth Corps Grant",
      funder: "Evergreen Trust",
      summary: "$50,000 to fund youth-led environmental justice and green-jobs training in the Pacific Northwest.",
      amountMinUsd: 20000,
      amountMaxUsd: 50000,
      deadline: "2026-09-30",
      geography: ["US-OR", "US-WA"],
      eligibilityText: "501(c)(3) or fiscally sponsored. Must involve youth ages 16-24 in program design.",
    }),
    expectEligible: true,
    expectScoreAtLeast: 65,
    expectScoreAtMost: 100,
  },
  {
    name: "ClearWater × Digital Equity Fund (wrong focus)",
    org: clearWater,
    opportunity: opp({
      id: "eval-7",
      title: "Digital Equity Community Fund",
      funder: "Northstar Corporate Giving",
      summary: "$25,000 general operating support for nonprofits closing the digital divide through coding programs.",
      amountMinUsd: 25000,
      amountMaxUsd: 25000,
      deadline: "2026-07-28",
      geography: ["US"],
      eligibilityText: "501(c)(3) organizations only. Preference for budgets under $1.5M.",
    }),
    expectEligible: false,
    expectScoreAtLeast: 0,
    expectScoreAtMost: 35,
  },
  {
    name: "Neighbors Rising (fiscally sponsored) × 501(c)(3)-only fund (ineligible on legal status)",
    org: forFiscalSponsor,
    opportunity: opp({
      id: "eval-8",
      title: "Digital Equity Community Fund",
      funder: "Northstar Corporate Giving",
      summary: "$25,000 general operating support for nonprofits closing the digital divide.",
      amountMinUsd: 25000,
      amountMaxUsd: 25000,
      deadline: "2026-07-28",
      geography: ["US"],
      eligibilityText: "501(c)(3) organizations only — fiscal sponsorship not accepted. Preference for budgets under $1.5M.",
    }),
    expectEligible: false,
    expectScoreAtLeast: 0,
    expectScoreAtMost: 40,
  },
  {
    name: "Neighbors Rising × EJ Youth Corps (fiscal sponsorship explicitly accepted)",
    org: forFiscalSponsor,
    opportunity: opp({
      id: "eval-9",
      title: "Environmental Justice Youth Corps Grant",
      funder: "Evergreen Trust",
      summary: "$50,000 for youth-led environmental justice and green-jobs training programs.",
      amountMinUsd: 20000,
      amountMaxUsd: 50000,
      deadline: "2026-09-30",
      geography: ["US-OR", "US-WA"],
      eligibilityText: "501(c)(3) or fiscally sponsored. Must involve youth ages 16-24 in program design.",
    }),
    expectEligible: false, // legally eligible on paper, but wrong geography (IL org, PNW-only fund) and wrong focus
    expectScoreAtLeast: 0,
    expectScoreAtMost: 35,
  },
  {
    name: "River Arts × Youth STEM Access Grant (wrong focus + geography)",
    org: riverArts,
    opportunity: opp({
      id: "eval-10",
      title: "Youth STEM Access Grant 2026",
      funder: "The Brightpath Foundation",
      summary: "Up to $75,000 for 501(c)(3)s delivering after-school STEM education in CA, OR, WA.",
      amountMinUsd: 15000,
      amountMaxUsd: 75000,
      deadline: "2026-08-15",
      geography: ["US-CA", "US-OR", "US-WA"],
      eligibilityText: "Must be a registered 501(c)(3). Program must serve youth ages 8-18.",
    }),
    expectEligible: false,
    expectScoreAtLeast: 0,
    expectScoreAtMost: 30,
  },
];
