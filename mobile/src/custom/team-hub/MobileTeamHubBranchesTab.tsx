import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { GitMerge } from 'lucide-react-native'
import type {
  TeamHubBranchOverview,
  TeamHubBranchWorktreeItem
} from '../../../../src/shared/custom/team-hub/team-hub-types'
import { useThemedStyles } from '../../theme/themed-styles'
import { mobileTeamHubStyles } from './mobile-team-hub-styles'

type MobileTeamHubBranchesTabProps = {
  branches: TeamHubBranchOverview | null
  unmergedBranches: TeamHubBranchWorktreeItem[]
  busy: boolean
  onMergeBranch: (item: TeamHubBranchWorktreeItem) => Promise<void>
}

export function MobileTeamHubBranchesTab({
  branches,
  unmergedBranches,
  busy,
  onMergeBranch
}: MobileTeamHubBranchesTabProps) {
  const styles = useThemedStyles(mobileTeamHubStyles)

  return (
    <ScrollView style={styles.listScroll} contentContainerStyle={styles.listContent}>
      {unmergedBranches.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            {branches?.repoName || '当前项目'} 没有未合入本地主分支的 Worktree。
          </Text>
        </View>
      ) : (
        unmergedBranches.map((item) => (
          <View key={item.path} style={styles.taskCard}>
            <Text style={styles.taskName}>{item.branch || item.displayName}</Text>
            <Text style={styles.taskSub}>
              +{item.unappliedCount} 提交 · {item.changedFilesCount} 文件
              {item.dirtyCount > 0 ? ` · ${item.dirtyCount} 未提交改动` : ''}
            </Text>
            {item.canSafeMerge && item.branch ? (
              <Pressable
                disabled={busy}
                onPress={() => void onMergeBranch(item)}
                style={styles.mergeBtn}
              >
                {busy ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <GitMerge size={14} color="#ffffff" />
                )}
                <Text style={styles.mergeBtnText}>
                  合入 {branches?.baseBranch || 'main'} 并清理
                </Text>
              </Pressable>
            ) : null}
          </View>
        ))
      )}
    </ScrollView>
  )
}
