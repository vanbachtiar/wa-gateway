interface Props {
  label: string
  value: string | number
  color?: string
}

export default function StatCard({ label, value, color = 'text-gray-900' }: Props) {
  return (
    <div className="bg-white rounded-xl border border-gray-100 p-6">
      <p className="text-sm text-gray-500 mb-1">{label}</p>
      <p className={`text-3xl font-bold ${color}`}>{value}</p>
    </div>
  )
}
