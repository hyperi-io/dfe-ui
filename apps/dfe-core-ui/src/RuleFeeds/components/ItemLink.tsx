import { TextLink } from '@/RuleFeeds/components/TextLink';
import { useRuleFeedsUrl, type ItemRef } from '@/RuleFeeds/hooks/url';

/** A rule's title, which opens the rule. */
export const ItemLink = ({
  feed,
  item,
  title,
}: ItemRef & { title?: string }) => {
  const { openItem } = useRuleFeedsUrl();

  return (
    <TextLink onClick={() => openItem({ feed, item })}>
      {title || item}
    </TextLink>
  );
};
