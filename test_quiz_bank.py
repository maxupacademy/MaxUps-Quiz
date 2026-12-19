import unittest

from compile_offline_db import assign_topic, normalize_question_row, build_syllabus_catalog_from_rows


class SheetBankTests(unittest.TestCase):
    def setUp(self):
        self.row = dict(id='example', sourceTab='คณิต_ม.ต้น', status='ready', question='2 + 3',
                        track='คณิตศาสตร์', topicName='บทชั่วคราว', questionType='mcq',
                        choice1='1', choice2='2', choice3='3', choice4='4', choice5='5',
                        answerIndex='4', answerChoiceNo='5', answerText='5', skill='คิดเลข')

    def test_five_choices_and_pending_topic(self):
        q = normalize_question_row(self.row)
        assign_topic(q, {}, {})
        self.assertTrue(q['taxonomyPending'])
        self.assertEqual(q['category'], 'บทชั่วคราว')
        self.assertEqual(q['answer'], 5)
        self.assertEqual(q['skill'], 'คิดเลข')

    def test_blank_topic_and_four_choices(self):
        q = normalize_question_row(dict(self.row, topicName='', choice5='', answerIndex='3',
                                        answerChoiceNo='4', answerText='4'))
        assign_topic(q, {}, {})
        self.assertEqual(q['category'], 'ยังไม่ระบุบท')
        self.assertEqual(len(q['choices']), 4)

    def test_invalid_key_and_held_rows(self):
        with self.assertRaises(ValueError):
            normalize_question_row(dict(self.row, choice5=''))
        with self.assertRaises(ValueError):
            normalize_question_row(dict(self.row, answerText='4'))
        self.assertIsNone(normalize_question_row(dict(self.row, status='need_figure')))
        self.assertEqual(build_syllabus_catalog_from_rows([{'topicId': 'incomplete'}]), [])
