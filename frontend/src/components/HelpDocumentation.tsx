import React, { useState } from "react";
import {
  BookOpenIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  SearchIcon,
  ExternalLinkIcon,
  InfoIcon,
  CalculatorIcon,
  TrendingUpIcon,
  ShieldIcon,
} from "lucide-react";

interface HelpSection {
  id: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  content: HelpItem[];
}

interface HelpItem {
  id: string;
  question: string;
  answer: string;
  formula?: string;
  example?: string;
  relatedTopics?: string[];
}

interface HelpDocumentationProps {
  searchable?: boolean;
  collapsible?: boolean;
  className?: string;
}

const HelpDocumentation: React.FC<HelpDocumentationProps> = ({
  searchable = true,
  collapsible = true,
  className = "",
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    new Set(["basics"])
  );
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());

  const helpSections: HelpSection[] = [
    {
      id: "basics",
      title: "Basic Concepts",
      icon: InfoIcon,
      content: [
        {
          id: "apy",
          question: "What is APY and how is it calculated?",
          answer:
            "Annual Percentage Yield (APY) represents the total return you can expect from providing liquidity over one year, including compound effects. Our APY is calculated dynamically based on multiple factors including pool health, corridor importance, and time-weighted bonuses.",
          formula:
            "APY = base_rate × corridor_multiplier × health_multiplier × (1 + time_bonus) × stability_multiplier",
          example:
            "If base rate is 5%, corridor multiplier is 1.5x, health multiplier is 1.2x, time bonus is 15%, and stability bonus is 10%, then APY = 5% × 1.5 × 1.2 × 1.15 × 1.1 = 11.385%",
          relatedTopics: ["Pool Health", "Corridor Importance", "Time Bonuses"],
        },
        {
          id: "pool-health",
          question: "How is pool health calculated?",
          answer:
            "Pool health is a composite score (0-100) that measures the overall quality and stability of a liquidity pool. It considers liquidity depth (40%), trading volume (30%), price stability (20%), and trading efficiency (10%).",
          formula:
            "health_score = (liquidity_weight × liquidity_score + volume_weight × volume_score + stability_weight × stability_score + efficiency_weight × efficiency_score) / 100",
          example:
            "A pool with 85/100 liquidity, 70/100 volume, 90/100 stability, and 80/100 efficiency would score: (40×85 + 30×70 + 20×90 + 10×80) / 100 = 81/100",
          relatedTopics: ["APY Calculation", "Reward Multipliers"],
        },
        {
          id: "corridor-importance",
          question: "What are payment corridors and why do they matter?",
          answer:
            "Payment corridors are specific asset pairs that are critical for cross-border payments and remittances. Pools serving important corridors (like USDC/XLM for USD transfers) receive higher reward multipliers to incentivize stable liquidity provision.",
          example:
            "USDC/XLM might have importance level 8/10, giving a 1.6x multiplier, while a less critical pair might have 5/10 for 1.0x multiplier",
          relatedTopics: ["APY Calculation", "Stellar Network"],
        },
      ],
    },
    {
      id: "rewards",
      title: "Reward System",
      icon: TrendingUpIcon,
      content: [
        {
          id: "time-bonuses",
          question: "How do time-weighted bonuses work?",
          answer:
            "The longer you provide liquidity, the higher your rewards. You earn an additional 1% bonus for each day you maintain your position, up to a maximum of 25% bonus after 25 days.",
          formula: "time_bonus = min(days_active × 0.01, 0.25)",
          example:
            "After 15 days: time_bonus = min(15 × 0.01, 0.25) = 15% bonus. After 30 days: time_bonus = min(30 × 0.01, 0.25) = 25% bonus (capped)",
          relatedTopics: ["Stability Bonus", "Penalty System"],
        },
        {
          id: "stability-bonus",
          question: "What is the stability bonus?",
          answer:
            "Liquidity providers who maintain their positions for more than 7 days without changes receive an additional 10% stability bonus. This encourages long-term, stable liquidity provision over short-term speculation.",
          example:
            "If your base APY is 10% and you qualify for the stability bonus, your effective APY becomes 11%",
          relatedTopics: ["Time Bonuses", "Penalty System"],
        },
        {
          id: "reward-claiming",
          question: "How and when can I claim rewards?",
          answer:
            "Rewards accumulate continuously and can be claimed at any time through the dashboard. There are no minimum claim amounts, but you'll need to pay Stellar network fees for the transaction.",
          relatedTopics: ["Wallet Integration", "Transaction Fees"],
        },
      ],
    },
    {
      id: "penalties",
      title: "Penalty System",
      icon: ShieldIcon,
      content: [
        {
          id: "early-withdrawal",
          question: "What is the early withdrawal penalty?",
          answer:
            "If you withdraw liquidity within 24 hours of providing it, your rewards for that period are reduced by 50%. This prevents gaming the system with very short-term positions.",
          example:
            "If you provided $1000 for 12 hours and earned $2 in rewards, the early withdrawal penalty would reduce this to $1",
          relatedTopics: ["Mercenary Penalty", "Time Bonuses"],
        },
        {
          id: "mercenary-penalty",
          question: "What is the mercenary liquidity penalty?",
          answer:
            "Frequent position changes (providing liquidity for less than 7 days repeatedly) result in a 25% reduction in rewards. This encourages stable, long-term liquidity provision.",
          example:
            "If you frequently add and remove liquidity every 3-4 days, your rewards would be reduced by 25%",
          relatedTopics: ["Early Withdrawal", "Stability Bonus"],
        },
      ],
    },
    {
      id: "technical",
      title: "Technical Details",
      icon: CalculatorIcon,
      content: [
        {
          id: "metrics-calculation",
          question: "How are pool metrics calculated and updated?",
          answer:
            "Pool metrics are calculated every 60 seconds using real-time data from the Stellar network. The system monitors liquidity depth, trading volume, price volatility, and slippage rates to compute health scores.",
          relatedTopics: ["Pool Health", "Real-time Updates"],
        },
        {
          id: "security",
          question: "How is the system secured against manipulation?",
          answer:
            "The system uses cryptographic signatures to verify off-chain metrics, implements reentrancy protection in smart contracts, and includes multiple validation layers to prevent gaming or manipulation.",
          relatedTopics: ["Smart Contracts", "Soroban Platform"],
        },
        {
          id: "governance",
          question: "How are system parameters updated?",
          answer:
            "Critical parameters like base rates and corridor weights are managed through governance mechanisms requiring admin authorization or multi-signature approval, ensuring transparency and preventing unauthorized changes.",
          relatedTopics: ["Parameter Updates", "Transparency"],
        },
      ],
    },
  ];

  const toggleSection = (sectionId: string) => {
    if (!collapsible) return;

    const newExpanded = new Set(expandedSections);
    if (newExpanded.has(sectionId)) {
      newExpanded.delete(sectionId);
    } else {
      newExpanded.add(sectionId);
    }
    setExpandedSections(newExpanded);
  };

  const toggleItem = (itemId: string) => {
    const newExpanded = new Set(expandedItems);
    if (newExpanded.has(itemId)) {
      newExpanded.delete(itemId);
    } else {
      newExpanded.add(itemId);
    }
    setExpandedItems(newExpanded);
  };

  const filteredSections = helpSections
    .map((section) => ({
      ...section,
      content: section.content.filter(
        (item) =>
          searchTerm === "" ||
          item.question.toLowerCase().includes(searchTerm.toLowerCase()) ||
          item.answer.toLowerCase().includes(searchTerm.toLowerCase())
      ),
    }))
    .filter((section) => section.content.length > 0);

  return (
    <div
      className={`bg-white rounded-lg shadow-sm border border-gray-200 ${className}`}
    >
      <div className="p-6 border-b border-gray-200">
        <div className="flex items-center gap-3 mb-4">
          <BookOpenIcon className="h-6 w-6 text-stellar-600" />
          <h3 className="text-lg font-semibold text-gray-900">
            Help & Documentation
          </h3>
        </div>

        {searchable && (
          <div className="relative">
            <SearchIcon className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search help topics..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:ring-stellar-500 focus:border-stellar-500"
            />
          </div>
        )}
      </div>

      <div className="max-h-96 overflow-y-auto">
        {filteredSections.length === 0 ? (
          <div className="p-6 text-center text-gray-500">
            <InfoIcon className="h-8 w-8 mx-auto mb-2 text-gray-400" />
            <p>No help topics found matching "{searchTerm}"</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {filteredSections.map((section) => (
              <div key={section.id}>
                {collapsible ? (
                  <button
                    onClick={() => toggleSection(section.id)}
                    className="w-full p-4 flex items-center justify-between hover:bg-gray-50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <section.icon className="h-5 w-5 text-stellar-600" />
                      <span className="font-medium text-gray-900">
                        {section.title}
                      </span>
                      <span className="text-sm text-gray-500">
                        ({section.content.length} topic
                        {section.content.length !== 1 ? "s" : ""})
                      </span>
                    </div>
                    {expandedSections.has(section.id) ? (
                      <ChevronDownIcon className="h-4 w-4 text-gray-400" />
                    ) : (
                      <ChevronRightIcon className="h-4 w-4 text-gray-400" />
                    )}
                  </button>
                ) : (
                  <div className="p-4 border-b border-gray-100">
                    <div className="flex items-center gap-3 mb-3">
                      <section.icon className="h-5 w-5 text-stellar-600" />
                      <span className="font-medium text-gray-900">
                        {section.title}
                      </span>
                    </div>
                  </div>
                )}

                {(expandedSections.has(section.id) || !collapsible) && (
                  <div className="bg-gray-50">
                    {section.content.map((item) => (
                      <div
                        key={item.id}
                        className="border-b border-gray-200 last:border-b-0"
                      >
                        <button
                          onClick={() => toggleItem(item.id)}
                          className="w-full p-4 text-left hover:bg-gray-100 transition-colors"
                        >
                          <div className="flex items-start justify-between">
                            <span className="font-medium text-gray-900 text-sm">
                              {item.question}
                            </span>
                            {expandedItems.has(item.id) ? (
                              <ChevronDownIcon className="h-4 w-4 text-gray-400 mt-0.5 flex-shrink-0 ml-2" />
                            ) : (
                              <ChevronRightIcon className="h-4 w-4 text-gray-400 mt-0.5 flex-shrink-0 ml-2" />
                            )}
                          </div>
                        </button>

                        {expandedItems.has(item.id) && (
                          <div className="px-4 pb-4 space-y-3">
                            <p className="text-sm text-gray-700 leading-relaxed">
                              {item.answer}
                            </p>

                            {item.formula && (
                              <div>
                                <h5 className="text-xs font-medium text-gray-600 mb-1">
                                  Formula:
                                </h5>
                                <code className="text-xs bg-white px-2 py-1 rounded border block">
                                  {item.formula}
                                </code>
                              </div>
                            )}

                            {item.example && (
                              <div>
                                <h5 className="text-xs font-medium text-gray-600 mb-1">
                                  Example:
                                </h5>
                                <p className="text-xs text-gray-600 bg-white px-2 py-1 rounded border">
                                  {item.example}
                                </p>
                              </div>
                            )}

                            {item.relatedTopics &&
                              item.relatedTopics.length > 0 && (
                                <div>
                                  <h5 className="text-xs font-medium text-gray-600 mb-1">
                                    Related Topics:
                                  </h5>
                                  <div className="flex flex-wrap gap-1">
                                    {item.relatedTopics.map((topic, index) => (
                                      <span
                                        key={index}
                                        className="text-xs bg-stellar-100 text-stellar-700 px-2 py-0.5 rounded"
                                      >
                                        {topic}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="p-4 border-t border-gray-200 bg-gray-50">
        <div className="flex items-center justify-between text-sm">
          <span className="text-gray-600">
            Need more help? Check our documentation
          </span>
          <a
            href="https://docs.stellar.org"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-stellar-600 hover:text-stellar-700 transition-colors"
          >
            <span>Stellar Docs</span>
            <ExternalLinkIcon className="h-3 w-3" />
          </a>
        </div>
      </div>
    </div>
  );
};

export default HelpDocumentation;
