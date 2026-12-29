import { useRuleFeedsUrl, type ItemRef } from '@/RuleFeeds/hooks/url';
import { Button } from 'antd';

/** A rule's title, which opens the rule. */
export const ItemLink = ({
  feed,
  item,
  title,
}: ItemRef & { title?: string }) => {
  const { openItem } = useRuleFeedsUrl();

  return (
    <Button
      type="link"
      className="h-auto! p-0! text-left whitespace-normal!"
      onClick={() => openItem({ feed, item })}
    >
      {title || item}
    </Button>
  );
};
