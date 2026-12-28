<?php

declare(strict_types=1);

namespace App\Modules\Customers\Enums;

/** What a family member is to the family's holder. */
enum Relationship: string
{
    case Holder = 'holder';
    case Spouse = 'spouse';
    case Child = 'child';
    case Parent = 'parent';
    case Sibling = 'sibling';
    case Other = 'other';

    /**
     * What a family member may be chosen as: holder comes only from changing the holder.
     *
     * @return list<string>
     */
    public static function members(): array
    {
        return array_values(array_map(
            fn (self $relationship): string => $relationship->value,
            array_filter(self::cases(), fn (self $relationship): bool => $relationship !== self::Holder),
        ));
    }

    /** What the old holder is to a member who becomes holder, from what that member was to them. */
    public static function ofOldHolder(?self $newHolderWas): self
    {
        return match ($newHolderWas) {
            self::Spouse, self::Sibling => $newHolderWas,
            self::Child => self::Parent,
            self::Parent => self::Child,
            default => self::Other,
        };
    }
}
