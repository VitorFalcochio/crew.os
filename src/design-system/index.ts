/**
 * Afterme Design System.
 * Uso: envolva a área em <ThemeRoot> e importe os componentes daqui.
 * Documentação: docs/design/DESIGN_SYSTEM.md · Vitrine (dev): /design-system
 */
export { ThemeRoot, type AftermeTheme, type ThemeRootProps } from "./theme-root";
export { Button, IconButton, buttonClassName, type ButtonProps, type IconButtonProps, type ButtonVariant, type ButtonSize } from "./components/button";
export { Field, Input, Textarea, Select, Checkbox, type FieldProps, type InputProps } from "./components/field";
export { Card, CardHeader, CardBody, CardFooter, type CardProps } from "./components/card";
export { Table, TableHead, TableBody, TableRow, TableHeaderCell, TableCell, TableEmpty, type SortDirection } from "./components/table";
export { Badge, StatusBadge, statusBadgeProps, type BadgeTone } from "./components/badge";
export { Modal, type ModalProps } from "./components/modal";
export { Tabs, type TabItem } from "./components/tabs";
export { SideNav, Breadcrumbs, SiteHeader, type SideNavSection, type SideNavItem, type BreadcrumbItem } from "./components/navigation";
export { Logo, AftermeMark, Avatar, EmptyState, initialsOf, type AvatarStatus } from "./components/identity";
export { CharacterPortrait, CharacterFigure, AFTERME_CHARACTERS, CHARACTER_FILES, characterAsset, characterAssetPath, characterIdFor, avatarStatusFor, type AftermeCharacter, type CharacterPose } from "./components/character";
export { tokenGroups } from "./tokens";
