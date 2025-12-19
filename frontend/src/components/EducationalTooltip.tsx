import React, { useState, useRef, useEffect } from "react";
import { HelpCircleIcon, XIcon, ExternalLinkIcon } from "lucide-react";

interface TooltipContent {
  title: string;
  description: string;
  formula?: string;
  example?: string;
  learnMoreUrl?: string;
  relatedTerms?: string[];
}

interface EducationalTooltipProps {
  content: TooltipContent;
  children?: React.ReactNode;
  position?: "top" | "bottom" | "left" | "right";
  trigger?: "hover" | "click";
  className?: string;
}

const EducationalTooltip: React.FC<EducationalTooltipProps> = ({
  content,
  children,
  position = "top",
  trigger = "hover",
  className = "",
}) => {
  const [isVisible, setIsVisible] = useState(false);
  const [actualPosition, setActualPosition] = useState(position);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isVisible && tooltipRef.current && triggerRef.current) {
      const tooltip = tooltipRef.current;
      const trigger = triggerRef.current;
      const rect = trigger.getBoundingClientRect();
      const tooltipRect = tooltip.getBoundingClientRect();
      const viewport = {
        width: window.innerWidth,
        height: window.innerHeight,
      };

      // Determine best position based on available space
      let bestPosition = position;

      if (position === "top" && rect.top < tooltipRect.height + 10) {
        bestPosition = "bottom";
      } else if (
        position === "bottom" &&
        rect.bottom + tooltipRect.height + 10 > viewport.height
      ) {
        bestPosition = "top";
      } else if (position === "left" && rect.left < tooltipRect.width + 10) {
        bestPosition = "right";
      } else if (
        position === "right" &&
        rect.right + tooltipRect.width + 10 > viewport.width
      ) {
        bestPosition = "left";
      }

      setActualPosition(bestPosition);
    }
  }, [isVisible, position]);

  const handleMouseEnter = () => {
    if (trigger === "hover") {
      setIsVisible(true);
    }
  };

  const handleMouseLeave = () => {
    if (trigger === "hover") {
      setIsVisible(false);
    }
  };

  const handleClick = () => {
    if (trigger === "click") {
      setIsVisible(!isVisible);
    }
  };

  const handleClose = () => {
    setIsVisible(false);
  };

  const getPositionClasses = () => {
    const baseClasses = "absolute z-50 w-80 max-w-sm";

    switch (actualPosition) {
      case "top":
        return `${baseClasses} bottom-full left-1/2 transform -translate-x-1/2 mb-2`;
      case "bottom":
        return `${baseClasses} top-full left-1/2 transform -translate-x-1/2 mt-2`;
      case "left":
        return `${baseClasses} right-full top-1/2 transform -translate-y-1/2 mr-2`;
      case "right":
        return `${baseClasses} left-full top-1/2 transform -translate-y-1/2 ml-2`;
      default:
        return `${baseClasses} bottom-full left-1/2 transform -translate-x-1/2 mb-2`;
    }
  };

  const getArrowClasses = () => {
    const baseClasses = "absolute w-3 h-3 bg-white border transform rotate-45";

    switch (actualPosition) {
      case "top":
        return `${baseClasses} top-full left-1/2 -translate-x-1/2 -mt-1.5 border-t-0 border-l-0`;
      case "bottom":
        return `${baseClasses} bottom-full left-1/2 -translate-x-1/2 -mb-1.5 border-b-0 border-r-0`;
      case "left":
        return `${baseClasses} left-full top-1/2 -translate-y-1/2 -ml-1.5 border-l-0 border-b-0`;
      case "right":
        return `${baseClasses} right-full top-1/2 -translate-y-1/2 -mr-1.5 border-r-0 border-t-0`;
      default:
        return `${baseClasses} top-full left-1/2 -translate-x-1/2 -mt-1.5 border-t-0 border-l-0`;
    }
  };

  return (
    <div className={`relative inline-block ${className}`}>
      <div
        ref={triggerRef}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onClick={handleClick}
        className="cursor-help"
      >
        {children || (
          <HelpCircleIcon className="h-4 w-4 text-gray-400 hover:text-gray-600 transition-colors" />
        )}
      </div>

      {isVisible && (
        <>
          {/* Backdrop for click-to-close */}
          {trigger === "click" && (
            <div className="fixed inset-0 z-40" onClick={handleClose} />
          )}

          <div ref={tooltipRef} className={getPositionClasses()}>
            {/* Arrow */}
            <div className={getArrowClasses()} />

            {/* Content */}
            <div className="bg-white border border-gray-200 rounded-lg shadow-lg p-4 relative">
              {/* Header */}
              <div className="flex items-start justify-between mb-3">
                <h4 className="font-semibold text-gray-900 text-sm leading-tight">
                  {content.title}
                </h4>
                {trigger === "click" && (
                  <button
                    onClick={handleClose}
                    className="ml-2 p-1 hover:bg-gray-100 rounded transition-colors"
                  >
                    <XIcon className="h-3 w-3 text-gray-400" />
                  </button>
                )}
              </div>

              {/* Description */}
              <p className="text-sm text-gray-700 mb-3 leading-relaxed">
                {content.description}
              </p>

              {/* Formula */}
              {content.formula && (
                <div className="mb-3">
                  <h5 className="text-xs font-medium text-gray-600 mb-1">
                    Formula:
                  </h5>
                  <code className="text-xs bg-gray-100 px-2 py-1 rounded border block">
                    {content.formula}
                  </code>
                </div>
              )}

              {/* Example */}
              {content.example && (
                <div className="mb-3">
                  <h5 className="text-xs font-medium text-gray-600 mb-1">
                    Example:
                  </h5>
                  <p className="text-xs text-gray-600 bg-gray-50 px-2 py-1 rounded">
                    {content.example}
                  </p>
                </div>
              )}

              {/* Related Terms */}
              {content.relatedTerms && content.relatedTerms.length > 0 && (
                <div className="mb-3">
                  <h5 className="text-xs font-medium text-gray-600 mb-1">
                    Related:
                  </h5>
                  <div className="flex flex-wrap gap-1">
                    {content.relatedTerms.map((term, index) => (
                      <span
                        key={index}
                        className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded"
                      >
                        {term}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Learn More Link */}
              {content.learnMoreUrl && (
                <div className="pt-2 border-t border-gray-100">
                  <a
                    href={content.learnMoreUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-xs text-stellar-600 hover:text-stellar-700 transition-colors"
                  >
                    <span>Learn more</span>
                    <ExternalLinkIcon className="h-3 w-3" />
                  </a>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default EducationalTooltip;
