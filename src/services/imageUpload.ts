/** 上传前的本地校验：类型与体积必须在进入预览和后续接口前拦住。 */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024

export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

export const ACCEPTED_IMAGE_LABEL = 'JPG、PNG、WebP'

export interface FileCheckResult {
  ok: boolean
  message: string
}

/** 返回可直接展示给用户的中文原因，避免静默失败或生成损坏的预览。 */
export function checkImageFile(file: File): FileCheckResult {
  if (!file) return { ok: false, message: '没有读取到文件，请重新选择。' }
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type as (typeof ACCEPTED_IMAGE_TYPES)[number])) {
    return { ok: false, message: `暂不支持这种格式（${file.type || '未知类型'}），请上传 ${ACCEPTED_IMAGE_LABEL} 图片。` }
  }
  if (file.size === 0) return { ok: false, message: '这张图片是空文件，请重新选择。' }
  if (file.size > MAX_UPLOAD_BYTES) {
    const megabytes = (file.size / 1024 / 1024).toFixed(1)
    return { ok: false, message: `图片约 ${megabytes} MB，超过 5 MB 上限，请压缩后再上传。` }
  }
  return { ok: true, message: '' }
}
