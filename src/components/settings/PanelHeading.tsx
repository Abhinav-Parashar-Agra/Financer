export function PanelHeading({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="border-b border-[#F3EFE9] pb-5">
      <h2 className="font-display text-[22px] leading-tight font-semibold tracking-[-0.03em] sm:text-[24px]">
        {title}
      </h2>
      <p className="mt-2 max-w-[68ch] text-[13px] leading-relaxed text-[#6B6B67]">{description}</p>
    </div>
  );
}
